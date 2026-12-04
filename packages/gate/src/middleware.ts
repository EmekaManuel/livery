import type { RequestHandler } from "express";
import { createRegistry, type Registry } from "./mcp.ts";
import { createNonceStore, type NonceStore } from "./nonces.ts";
import { HEADERS, parseKeyHeader, type ExternalKey, type ReasonCode } from "./protocol.ts";
import { TESTNET_CONTRACTS, verifyHandshake, type Contracts, type Impersonation, type VerifiedAgent } from "./verify.ts";

export interface VerdictEvent {
  verdict: "ALLOW" | ReasonCode;
  badge: string;
  key: ExternalKey | null;
  method: string;
  path: string;
  agent?: VerifiedAgent;
  at: number;
}

export interface LiveryOptions {
  /** The name buyers sign for, such as `api.datadesk.dev`. Never taken from the request. */
  audience: string;
  registry?: Registry;
  nonces?: NonceStore;
  contracts?: Contracts;
  ttlSeconds?: number;
  onVerdict?: (event: VerdictEvent) => void;
  /** Called with proof when someone claims a badge that is not theirs, see `createProofReporter`. */
  onImpersonation?: (evidence: Impersonation) => void;
  /** Unix time in seconds. */
  now?: () => number;
}

/** Express middleware that only lets a request through once the caller proves it is its badge. */
export function livery(options: LiveryOptions): RequestHandler {
  const registry = options.registry ?? createRegistry();
  const nonces = options.nonces ?? createNonceStore();
  const contracts = options.contracts ?? TESTNET_CONTRACTS;
  const ttl = options.ttlSeconds ?? 60;
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));

  return async (req, res, next) => {
    const nonce = req.get(HEADERS.nonce);
    const signature = req.get(HEADERS.signature);
    const request = { method: req.method, path: req.originalUrl };

    if (nonce === undefined && signature === undefined) {
      const challenge = nonces.issue({ audience: options.audience, ...request }, clock(), ttl);
      res.status(402).json({ error: "HANDSHAKE_REQUIRED", livery: challenge });
      return;
    }

    const badge = req.get(HEADERS.badge) ?? "";
    const key = parseKeyHeader(req.get(HEADERS.key) ?? "");
    const event = { badge, key, ...request, at: clock() };

    let verdict;
    try {
      verdict = await verifyHandshake(
        { ...request, badge, key, nonce: nonce ?? "", signature: signature ?? "" },
        { audience: options.audience, registry, nonces, contracts, now: clock() },
      );
    } catch (error) {
      console.error("livery: registry check failed", error);
      res.status(503).json({ error: "REGISTRY_UNAVAILABLE" });
      return;
    }

    if (!verdict.ok) {
      options.onVerdict?.({ ...event, verdict: verdict.code });
      if (verdict.impersonation) options.onImpersonation?.(verdict.impersonation);
      res.status(403).json({ error: verdict.code, detail: verdict.detail });
      return;
    }
    options.onVerdict?.({ ...event, verdict: "ALLOW", agent: verdict.agent });
    res.locals.livery = verdict.agent;
    next();
  };
}
