import { AccountAddress, AccountTransactionType, Transaction, type AccountInfo, type CcdAmount } from "@concordium/web-sdk";
import {
  checkTransfer,
  createSpendStore,
  fromWire,
  LEASH_KEYS,
  readMandate,
  signatureFor,
  toMicroCcd,
  type Registry,
  type SpendStore,
} from "@manuelofthenorth/livery-gate";

/** Longest a co-signed payment may stay valid, in seconds. */
const MAX_LIFETIME = 180;

export interface GuardedWallet {
  /** CIS-8004 token id of the agent this wallet belongs to. */
  tokenId: number;
  /** The guard's key: position 1 of the wallet. Not enough on its own to spend. */
  guardKey: string;
}

export interface GuardOptions {
  /** Wallets this guard co-signs for, by account address. */
  wallets: Record<string, GuardedWallet>;
  registry: Registry;
  /** Reads an account from the chain, to check the agent really signed. */
  accountInfo: (account: string) => Promise<AccountInfo>;
  /** The account's next unused sequence number, to give back allowance for payments that never happened. */
  nextNonce?: (account: string) => Promise<bigint>;
  spending?: SpendStore;
  /** Unix time in seconds. */
  now?: () => number;
}

export type GuardCode = "BAD_REQUEST" | "UNKNOWN_WALLET" | "BAD_SIGNATURE" | "REVOKED" | "PAYER_MISMATCH" | "PAUSED" | "MANDATE_EXCEEDED";
export type GuardAnswer = { ok: true; signature: string } | { ok: false; code: GuardCode; detail: string };

const refuse = (code: GuardCode, detail: string): GuardAnswer => ({ ok: false, code, detail });

/** A plain sponsored CCD transfer, the only thing a guard ever signs. */
function readTransfer(wire: unknown) {
  const signable = fromWire(wire);
  if (signable.version !== 1 || signable.payload.type !== AccountTransactionType.Transfer) return null;
  const { sender, sponsor, expiry, nonce } = signable.header as unknown as {
    sender: AccountAddress.Type;
    sponsor?: { account: AccountAddress.Type };
    expiry: { expiryEpochSeconds: bigint };
    nonce: { value: bigint };
  };
  // With a sponsor, the wallet loses exactly the amount transferred: it pays no fee.
  if (!sponsor || String(sponsor.account) === String(sender)) return null;
  const payload = signable.payload as unknown as { amount: CcdAmount.Type; toAddress: AccountAddress.Type };
  return {
    sender: String(sender),
    payTo: String(payload.toAddress),
    amount: BigInt(payload.amount.microCcdAmount),
    expiry: Number(expiry.expiryEpochSeconds),
    nonce: BigInt(nonce.value),
  };
}

/**
 * Holds one key of each agent wallet and co-signs a payment only inside the owner's mandate,
 * counting the daily cap across every seller. Throws if the chain cannot be read.
 */
export function createGuard(options: GuardOptions) {
  const spending = options.spending ?? createSpendStore();
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));
  let open: { account: string; nonce: bigint; expiry: number; reservation: number }[] = [];

  /** A payment whose nonce is still unused after it expired never happened. */
  async function reconcile(account: string, now: number) {
    if (!options.nextNonce) return;
    const expired = open.filter((p) => p.account === account && p.expiry < now - 30);
    if (!expired.length) return;
    const next = await options.nextNonce(account);
    for (const payment of expired) if (next <= payment.nonce) spending.release(payment.reservation);
    open = open.filter((p) => !expired.includes(p));
  }

  async function signedByAgent(wire: unknown, signature: string, account: string) {
    const info = await options.accountInfo(account);
    const credential = (info.accountCredentials as Record<number, { value: { contents: { credentialPublicKeys: { keys: Record<number, unknown> } } } }>)[0];
    const key = credential?.value.contents.credentialPublicKeys.keys[LEASH_KEYS.agent];
    if (!key) return false;
    const agentOnly = {
      accountAddress: AccountAddress.fromBase58(account),
      accountThreshold: 1,
      accountCredentials: { 0: { value: { contents: { credentialPublicKeys: { keys: { [LEASH_KEYS.agent]: key }, threshold: 1 } } } } },
    };
    return Transaction.verifySignature(fromWire(wire), { 0: { [LEASH_KEYS.agent]: signature } }, agentOnly as unknown as AccountInfo);
  }

  async function cosign(request: { transaction?: unknown; signature?: unknown }): Promise<GuardAnswer> {
    let transfer: ReturnType<typeof readTransfer>;
    try {
      transfer = readTransfer(request.transaction);
    } catch {
      transfer = null;
    }
    const { signature } = request;
    if (!transfer || typeof signature !== "string" || !/^[0-9a-fA-F]{128}$/.test(signature)) {
      return refuse("BAD_REQUEST", "only a sponsored CCD transfer signed by the agent is considered");
    }
    const wallet = options.wallets[transfer.sender];
    if (!wallet) return refuse("UNKNOWN_WALLET", "this guard holds no key for that wallet");
    // Without this, anyone who knows the wallet's address could use up its daily allowance.
    if (!(await signedByAgent(request.transaction, signature, transfer.sender))) {
      return refuse("BAD_SIGNATURE", "the agent's key did not sign this transaction");
    }
    const now = clock();
    if (!(transfer.expiry > now && transfer.expiry <= now + MAX_LIFETIME)) {
      return refuse("BAD_REQUEST", `a payment must expire within ${MAX_LIFETIME} seconds`);
    }

    const [status, registered, mandate] = await Promise.all([
      options.registry.call<{ active: boolean }>("is_active", { token_id: wallet.tokenId }),
      options.registry.call<{ agent_wallet: string | null }>("get_agent_wallet", { token_id: wallet.tokenId }),
      readMandate(options.registry, wallet.tokenId),
    ]);
    if (!status.active) return refuse("REVOKED", "the agent has been revoked");
    // The owner can register a different wallet at any time, so check it is still this agent's.
    if (registered.agent_wallet !== transfer.sender) return refuse("PAYER_MISMATCH", "this is no longer the agent's registered wallet");
    const refusal = checkTransfer(mandate, { amount: transfer.amount, payTo: transfer.payTo, now });
    if (refusal) return refuse(refusal.code, refusal.detail);

    await reconcile(transfer.sender, now);
    const reservation = spending.reserve(`wallet:${transfer.sender}`, transfer.amount, toMicroCcd(mandate!.maxPerDay), now);
    if (reservation === null) return refuse("MANDATE_EXCEEDED", `this payment would pass the daily cap of ${mandate!.maxPerDay} CCD`);
    try {
      const cosignature = await signatureFor(request.transaction, LEASH_KEYS.guard, wallet.guardKey);
      open.push({ account: transfer.sender, nonce: transfer.nonce, expiry: transfer.expiry, reservation });
      return { ok: true, signature: cosignature };
    } catch (error) {
      spending.release(reservation);
      throw error;
    }
  }

  return { cosign, spending };
}

export type Guard = ReturnType<typeof createGuard>;
