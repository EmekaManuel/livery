import { RegistryToolError, type Registry } from "./mcp.ts";
import type { NonceStore } from "./nonces.ts";
import { challengeMessage, type ExternalKey, type ReasonCode } from "./protocol.ts";
import { verifySignature } from "./signature.ts";

export interface Contracts {
  cis8004: number;
  cis8: number;
}

export const TESTNET_CONTRACTS: Contracts = { cis8004: 12802, cis8: 12801 };

export interface HandshakeRequest {
  badge: string;
  key: ExternalKey | null;
  nonce: string;
  signature: string;
  method: string;
  path: string;
}

export interface VerifiedAgent {
  badge: string;
  tokenId: number;
  owner: string;
}

/** A signature in which one account's key claimed another owner's badge. The Ledger can check it itself. */
export interface Impersonation {
  /** CIS-8004 token id of the agent whose badge was claimed. */
  agent: number;
  key: ExternalKey;
  message: Uint8Array;
  signature: string;
  /** The account the signing key is bound to. */
  offender: string;
}

export type Verdict =
  | { ok: true; agent: VerifiedAgent }
  | { ok: false; code: ReasonCode; detail: string; impersonation?: Impersonation };

export interface VerifyContext {
  audience: string;
  registry: Registry;
  nonces: NonceStore;
  contracts: Contracts;
  now: number;
}

const reject = (code: ReasonCode, detail: string): Verdict => ({ ok: false, code, detail });

interface Binding {
  owner: string;
  status: string;
}
interface AgentRecord {
  token_address: string;
  token_id_u64: number;
  owner_account: string;
}

/**
 * Runs the handshake checks, stopping at the first failure.
 * Throws if the registry cannot be reached, so callers fail closed.
 */
export async function verifyHandshake(request: HandshakeRequest, context: VerifyContext): Promise<Verdict> {
  const { registry, nonces, audience, contracts, now } = context;
  const { key, badge, nonce } = request;

  // 1. Proof of possession. A nonce is only spent once the signature is good,
  //    so nobody without the key can burn another agent's challenge.
  if (!key) return reject("BAD_SIGNATURE", "X-Agent-Key is missing or malformed");
  const expiry = nonces.expiryOf(nonce);
  if (expiry === undefined) return reject("NONCE_REUSED", "unknown nonce; request a new challenge");
  const message = challengeMessage({ nonce, audience, method: request.method, path: request.path, expiry }, badge);
  if (!(await verifySignature(key, message, request.signature))) {
    return reject("BAD_SIGNATURE", "signature does not match this key and request");
  }
  if (!nonces.spend(nonce, now)) return reject("NONCE_REUSED", "nonce already used or expired");

  const externalReference = { contract_address: { index: contracts.cis8, subindex: 0 }, kind: "Cis8", key };
  const [binding, presented, agent] = await Promise.all([
    registry.call<Binding | null>("owner_of_key", { external_key: key }),
    presentedBadge(registry, badge, contracts),
    registry.call<AgentRecord | null>("agent_by_external_reference", { external_reference: externalReference }),
  ]);

  // 2. The key is bound to a Concordium account.
  if (!binding || binding.status !== "Active") return reject("NOT_BOUND", "key has no active CIS-8 binding");

  // 3. The presented badge is checked for revocation before the lookup by key,
  //    because revoking clears the agent's external_reference.
  if (!presented) return reject("BADGE_MISMATCH", "badge is not an agent in this registry");
  if (!presented.active) return reject("REVOKED", "agent has been revoked");

  // 4. The agent this key backs is the one whose badge was presented.
  if (!agent || agent.token_address !== badge || agent.owner_account !== binding.owner) {
    const claimed = await registry.call<{ owner_account: string } | null>("agent_of", { token_id: presented.tokenId });
    // Only what the Ledger will accept: an ed25519 key answering to someone other than the agent's owner.
    const provable = key.key_type === "ed25519" && !!claimed && claimed.owner_account !== binding.owner;
    return {
      ok: false,
      code: "BADGE_MISMATCH",
      detail: "this key does not back the presented badge",
      impersonation: provable
        ? { agent: presented.tokenId, key, message, signature: request.signature.replace(/^0x/, ""), offender: binding.owner }
        : undefined,
    };
  }

  // 5. The Agent Card still matches its on-chain hash. Anything but `true` fails.
  const card = await registry.call<{ match: boolean | null }>("verify_agent_card", { token_id: agent.token_id_u64 });
  if (card.match !== true) return reject("CARD_TAMPERED", "Agent Card does not match its on-chain hash");

  return { ok: true, agent: { badge, tokenId: agent.token_id_u64, owner: binding.owner } };
}

/** Resolves a badge string, or null if it does not name an agent in our CIS-8004 contract. */
async function presentedBadge(registry: Registry, badge: string, contracts: Contracts) {
  let token: { contract_index: number; contract_subindex: number; token_id_u64: number };
  try {
    token = await registry.call("parse_token_address", { token_address: badge });
  } catch (error) {
    if (error instanceof RegistryToolError) return null;
    throw error;
  }
  if (token.contract_index !== contracts.cis8004 || token.contract_subindex !== 0) return null;
  const status = await registry.call<{ exists: boolean; active: boolean }>("is_active", { token_id: token.token_id_u64 });
  return status.exists ? { active: status.active, tokenId: token.token_id_u64 } : null;
}
