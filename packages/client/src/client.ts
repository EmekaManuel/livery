import { challengeMessage, formatKeyHeader, HEADERS, type Challenge } from "@manuelofthenorth/livery-gate/protocol";
import { PaymentRefused, type Payer } from "./payer.ts";
import type { AgentSigner } from "./signers.ts";

export interface LiveryClientOptions {
  /** The agent's Concordium badge (Base58 token address). */
  badge: string;
  signer: AgentSigner;
  /** Pays priced routes, see `concordiumPayer`. Without it a priced route answers PAYMENT_REQUIRED. */
  pay?: Payer;
  /** The audience expected for a URL. Defaults to the URL's host. */
  audience?: string;
  fetch?: typeof fetch;
  /** Unix time in seconds. */
  now?: () => number;
}

export class HandshakeRefused extends Error {}

/** Longest lifetime the client will sign for, in seconds. */
const MAX_LIFETIME = 120;

/**
 * `fetch` for buyer agents: answers a Livery challenge, pays if asked to, and retries once.
 * The request body must be re-sendable (a string or bytes, not a stream).
 */
export function liveryFetch(options: LiveryClientOptions) {
  const doFetch = options.fetch ?? fetch;
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));

  return async function (input: string | URL, init: RequestInit = {}): Promise<Response> {
    const url = new URL(input);
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers);
    headers.set(HEADERS.badge, options.badge);
    headers.set(HEADERS.key, formatKeyHeader(options.signer.key));

    const first = await doFetch(url, { ...init, method, headers, redirect: "manual" });
    if (first.status !== 402) return first;
    const body = (await first.clone().json().catch(() => null)) as { livery?: Challenge } | null;
    const challenge = body?.livery;
    if (!challenge) return first;

    // Only sign for the request we are actually making. Without this, a dishonest seller
    // could relay another seller's challenge and spend our signature there.
    const expected = {
      audience: options.audience ?? url.host,
      method,
      path: url.pathname + url.search,
    };
    for (const field of ["audience", "method", "path"] as const) {
      if (challenge[field] !== expected[field]) {
        throw new HandshakeRefused(`challenge ${field} is "${challenge[field]}", expected "${expected[field]}"`);
      }
    }
    const now = clock();
    if (!(challenge.expiry > now && challenge.expiry <= now + MAX_LIFETIME)) {
      throw new HandshakeRefused("challenge expiry is out of range");
    }
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(challenge.nonce)) throw new HandshakeRefused("challenge nonce is malformed");

    headers.set(HEADERS.nonce, challenge.nonce);
    headers.set(HEADERS.signature, await options.signer.sign(challengeMessage(challenge, options.badge)));
    let refused: PaymentRefused | undefined;
    if (options.pay && first.headers.has("payment-required")) {
      try {
        for (const [name, value] of Object.entries(await options.pay(first))) headers.set(name, value);
      } catch (error) {
        if (!(error instanceof PaymentRefused)) throw error;
        refused = error;
      }
    }
    // If our guard would not pay, still send the handshake: the seller's own refusal says why, with a receipt.
    const second = await doFetch(url, { ...init, method, headers, redirect: "manual" });
    if (refused && second.status === 402) throw refused;
    return second;
  };
}
