import { AccountAddress, CcdAmount, SequenceNumber, Transaction, TransactionExpiry } from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";
import { LEASH_KEYS, LEASH_THRESHOLD, signatureFor, toWire, withSignatures } from "@livery/gate/wire";
import { PaymentRefused, payWith, type Payer } from "./payer.ts";

/** Asks the wallet's guard to co-sign an unsigned transaction the agent has signed. Returns the guard's signature. */
export type Guard = (request: { transaction: unknown; signature: string }) => Promise<string>;

export function httpGuard(url: string, doFetch: typeof fetch = fetch): Guard {
  return async (request) => {
    const response = await doFetch(new URL("/cosign", url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    const body = (await response.json().catch(() => ({}))) as { signature?: string; error?: string; detail?: string };
    if (response.ok && body.signature) return body.signature;
    if (response.status === 403) throw new PaymentRefused(body.error ?? "REFUSED", body.detail ?? "the guard refused");
    throw new Error(`the guard could not answer (${response.status} ${body.error ?? ""})`);
  };
}

export interface LeashedPayerOptions {
  /** The agent's wallet. Its key is not enough to spend: the guard must co-sign. */
  wallet: { account: string; agentKey: string };
  guard: Guard;
  nextNonce?: (account: AccountAddress.Type) => Promise<SequenceNumber.Type>;
  /** Unix time in seconds. */
  now?: () => number;
}

/** Pays in testnet CCD from a wallet that needs the agent and its guard to sign. */
export function leashedPayer(options: LeashedPayerOptions): Payer {
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));
  const sender = AccountAddress.fromBase58(options.wallet.account);
  let node: ConcordiumGRPCNodeClient | undefined;
  const nextNonce =
    options.nextNonce ??
    (async (account) => {
      node ??= new ConcordiumGRPCNodeClient("grpc.testnet.concordium.com", 20000, credentials.createSsl());
      return (await node.getNextAccountNonce(account)).nonce;
    });

  return async (response) => {
    let refused: PaymentRefused | undefined;
    const pay = payWith({
      scheme: "exact",
      async createPaymentPayload(x402Version, requirements) {
        const sponsor = requirements.extra?.feePayer;
        if (requirements.asset !== "CCD" || !/^\d+$/.test(requirements.amount) || typeof sponsor !== "string") {
          throw new Error("a leashed wallet only pays sponsored CCD");
        }
        const unsigned = Transaction.transfer({
          amount: CcdAmount.fromMicroCcd(BigInt(requirements.amount)),
          toAddress: AccountAddress.fromBase58(requirements.payTo),
        })
          .addMetadata({
            sender,
            nonce: await nextNonce(sender),
            expiry: TransactionExpiry.fromEpochSeconds(clock() + requirements.maxTimeoutSeconds - 5),
          })
          .addMultiSig(LEASH_THRESHOLD)
          .addSponsor(AccountAddress.fromBase58(sponsor))
          .build();
        const transaction = toWire(unsigned);
        const mine = await signatureFor(transaction, LEASH_KEYS.agent, options.wallet.agentKey);
        try {
          const theirs = await options.guard({ transaction, signature: mine });
          const signed = await withSignatures(transaction, { [LEASH_KEYS.agent]: mine, [LEASH_KEYS.guard]: theirs });
          return { x402Version, payload: { signedTransaction: toWire(signed) } };
        } catch (error) {
          if (error instanceof PaymentRefused) refused = error;
          throw error;
        }
      },
    });
    try {
      return await pay(response);
    } catch (error) {
      // x402 wraps what a scheme throws; the buyer needs the guard's own words.
      throw refused ?? error;
    }
  };
}
