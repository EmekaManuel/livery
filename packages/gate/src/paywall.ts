import { createHash } from "node:crypto";
import { CONCORDIUM_TESTNET_CAIP2 } from "@x402/concordium";
import { ExactConcordiumScheme } from "@x402/concordium/exact/server";
import { decodePaymentResponseHeader, decodePaymentSignatureHeader } from "@x402/core/http";
import { x402ResourceServer, type FacilitatorClient } from "@x402/core/server";
import { paymentMiddleware } from "@x402/express";
import type { Request, RequestHandler, Response } from "express";
import { toMicroCcd } from "./amount.ts";
import { decodeMandate, MANDATE_KEY, type Mandate } from "./mandate.ts";
import { createRegistry, type Registry } from "./mcp.ts";
import { createNonceStore, type NonceStore } from "./nonces.ts";
import { checkMandate } from "./policy.ts";
import { HEADERS, parseKeyHeader, type ReasonCode } from "./protocol.ts";
import { createReceiptStore, type ReceiptStore, type ReceiptVerdict } from "./receipts.ts";
import { createSpendStore, type SpendStore } from "./spending.ts";
import { TESTNET_CONTRACTS, verifyHandshake, type Contracts, type Impersonation, type VerifiedAgent } from "./verify.ts";

const PAYMENT_HEADERS = ["payment-signature", "x-payment"] as const;
const MAX_BADGE = 100;

export interface PaywallOptions {
  /** The name buyers sign for. Never taken from the request. */
  audience: string;
  /** The seller's testnet account. */
  payTo: string;
  facilitator: FacilitatorClient;
  registry?: Registry;
  nonces?: NonceStore;
  spending?: SpendStore;
  receipts?: ReceiptStore;
  contracts?: Contracts;
  ttlSeconds?: number;
  onReceipt?: (receipt: { id: number; verdict: ReceiptVerdict; badge: string; route: string; tx: string }) => void;
  /** Called with proof when someone claims a badge that is not theirs, see `createProofReporter`. */
  onImpersonation?: (evidence: Impersonation) => void;
  /** Unix time in seconds. */
  now?: () => number;
}

export interface PaidRoute {
  /** Price in CCD, such as "0.10". */
  price: string;
  description?: string;
}

/**
 * Handshake, mandate, x402 payment and receipt for paid routes.
 * Attach `paid()` to the route itself (`app.get(path, gate.paid(...), handler)`), so Express's own
 * matching decides what is guarded.
 */
export function createPaywall(options: PaywallOptions) {
  const registry = options.registry ?? createRegistry();
  const nonces = options.nonces ?? createNonceStore();
  const spending = options.spending ?? createSpendStore();
  const receipts = options.receipts ?? createReceiptStore();
  const contracts = options.contracts ?? TESTNET_CONTRACTS;
  const ttl = options.ttlSeconds ?? 60;
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));
  const resourceServer = new x402ResourceServer(options.facilitator).register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme());

  function paid(route: PaidRoute): RequestHandler {
    const price = toMicroCcd(route.price);
    const payment = paymentMiddleware(
      {
        accepts: {
          scheme: "exact",
          network: CONCORDIUM_TESTNET_CAIP2,
          payTo: options.payTo,
          price: { asset: "CCD", amount: price.toString() },
          maxTimeoutSeconds: 120,
        },
        description: route.description,
        mimeType: "application/json",
        // The 402 carries the x402 requirements in its header and our challenge in its body.
        unpaidResponseBody: (context) => {
          const path = context.adapter.getUrl().replace(/^[a-z]+:\/\/[^/]*/i, "");
          const challenge = nonces.issue({ audience: options.audience, method: context.method, path }, clock(), ttl);
          return { contentType: "application/json", body: { error: "HANDSHAKE_REQUIRED", livery: challenge } };
        },
      },
      resourceServer,
    );

    return async (req, res, next) => {
      // x402 never charges OPTIONS, so it must not reach a paid handler (mount CORS before the gate).
      if (req.method === "OPTIONS") return void res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
      const nonce = req.get(HEADERS.nonce);
      const signature = req.get(HEADERS.signature);
      if (nonce === undefined && signature === undefined) {
        // A payment without a handshake is never looked at.
        for (const header of PAYMENT_HEADERS) delete req.headers[header];
        await payment(req, res, () => next(new Error("livery: unpaid request reached a paid route")));
        return;
      }

      const badge = (req.get(HEADERS.badge) ?? "").slice(0, MAX_BADGE);
      const record = recorder(req, res, badge, price);
      const refuse = (code: ReasonCode, detail: string) => {
        record.rejected(code);
        res.status(403).json({ error: code, detail });
      };

      let agent: VerifiedAgent;
      try {
        const request = { method: req.method, path: req.originalUrl, badge, key: parseKeyHeader(req.get(HEADERS.key) ?? "") };
        const verdict = await verifyHandshake(
          { ...request, nonce: nonce ?? "", signature: signature ?? "" },
          { audience: options.audience, registry, nonces, contracts, now: clock() },
        );
        if (!verdict.ok) {
          if (verdict.impersonation) options.onImpersonation?.(verdict.impersonation);
          return refuse(verdict.code, verdict.detail);
        }
        agent = verdict.agent;
        record.identified(agent);

        // The mandate comes first: a buyer whose guard will not co-sign an over-limit
        // payment still gets the refusal, and the receipt, from us.
        const mandate = await readMandate(registry, agent.tokenId);
        const now = clock();
        const refusal = checkMandate(mandate, { amount: price, audience: options.audience, payTo: options.payTo, now });
        if (refusal) return refuse(refusal.code, refusal.detail);

        const payer = paymentSender(req);
        if (!payer) {
          record.rejected("PAYMENT_FAILED");
          return void res.status(402).json({ error: "PAYMENT_REQUIRED", detail: "no readable payment was attached" });
        }
        const wallet = await registry.call<{ agent_wallet: string | null }>("get_agent_wallet", { token_id: agent.tokenId });
        if (payer !== wallet.agent_wallet) return refuse("PAYER_MISMATCH", "payment is not from this agent's registered wallet");
        const reservation = spending.reserve(badge, price, toMicroCcd(mandate!.maxPerDay), now);
        if (reservation === null) return refuse("MANDATE_EXCEEDED", `this call would pass the daily cap of ${mandate!.maxPerDay} CCD`);
        record.onUnpaid(() => spending.release(reservation));
      } catch (error) {
        console.error("livery: could not check the request", error);
        record.discard();
        return void res.status(503).json({ error: "REGISTRY_UNAVAILABLE" });
      }

      res.locals.livery = agent;
      await payment(req, res, next);
    };
  }

  /** Writes one receipt when the response is ended, whatever ended it. */
  function recorder(req: Request, res: Response, badge: string, price: bigint) {
    const body = createHash("sha256");
    const write = res.write;
    const end = res.end;
    let owner: string | null = null;
    let refused: ReceiptVerdict | null = null;
    let release: (() => void) | null = null;
    const restore = () => {
      res.write = write;
      res.end = end;
    };
    const hash = (chunk: unknown, encoding: unknown) => {
      if (typeof chunk === "string") body.update(chunk, typeof encoding === "string" ? (encoding as BufferEncoding) : "utf8");
      else if (chunk instanceof Uint8Array) body.update(chunk);
    };

    res.write = function (this: Response, ...args: unknown[]) {
      hash(args[0], args[1]);
      return Reflect.apply(write, this, args) as boolean;
    } as Response["write"];

    res.end = function (this: Response, ...args: unknown[]) {
      restore();
      hash(args[0], args[1]);
      const settlement = readSettlement(res);
      const verdict = refused ?? (settlement?.success ? "ALLOW" : "PAYMENT_FAILED");
      const tx = settlement?.transaction ?? "";
      // A failed settlement that names a transaction may still have moved money, so it stays counted.
      if (verdict !== "ALLOW" && !tx) release?.();
      const route = `${req.method} ${req.baseUrl}${req.path}`;
      const id = receipts.add({ badge, owner, route, amount: price.toString(), verdict, at: clock(), responseHash: body.digest("hex"), tx });
      options.onReceipt?.({ id, verdict, badge, route, tx });
      return Reflect.apply(end, this, args) as Response;
    } as Response["end"];

    return {
      identified: (agent: VerifiedAgent) => void (owner = agent.owner),
      rejected: (verdict: ReceiptVerdict) => void (refused = verdict),
      onUnpaid: (undo: () => void) => void (release = undo),
      discard: () => {
        release?.();
        restore();
      },
    };
  }

  return { paid, receipts, spending };
}

/** The account that signed the payment. The facilitator verifies that it really did. */
function paymentSender(req: Request): string | null {
  const header = req.get(PAYMENT_HEADERS[0]);
  if (!header) return null;
  try {
    const payload = decodePaymentSignatureHeader(header).payload as { signedTransaction?: { header?: { sender?: unknown } } };
    const sender = payload.signedTransaction?.header?.sender;
    return typeof sender === "string" ? sender : null;
  } catch {
    return null;
  }
}

function readSettlement(res: Response) {
  const header = res.getHeader("payment-response");
  if (typeof header !== "string") return null;
  try {
    return decodePaymentResponseHeader(header);
  } catch {
    return null;
  }
}

export async function readMandate(registry: Registry, tokenId: number): Promise<Mandate | null> {
  const stored = await registry.call<{ value_hex: string } | null>("get_metadata", { token_id: tokenId, key: MANDATE_KEY });
  if (!stored) return null;
  try {
    return decodeMandate(stored.value_hex);
  } catch {
    return null;
  }
}
