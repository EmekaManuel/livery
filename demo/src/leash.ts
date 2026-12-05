// Where the keys of scout's two-of-three wallet live. Each file would be on a different machine for real.
import { resolve } from "node:path";
import { buildAccountSigner } from "@concordium/web-sdk";
import nacl from "tweetnacl";
import { readJson, writeSecretJson } from "./state.ts";

const keyFile = (file: string) => resolve(import.meta.dirname, "..", ".keys", file);

export const SCOUT_WALLET = () => resolve(import.meta.dirname, "../..", process.env.SCOUT_WALLET_EXPORT || "demo/.keys/scout-wallet.export");
export const GUARD_FILE = keyFile("scout-guard.json");
export const RECOVERY_FILE = keyFile("owner-recovery.json");
export const GUARD_PORT = Number(process.env.GUARD_PORT || 4022);
export const GUARD_URL = process.env.GUARD_URL || `http://127.0.0.1:${GUARD_PORT}`;

export interface WalletKey {
  account: string;
  signKey: string;
  verifyKey: string;
}
export interface GuardFile extends WalletKey {
  tokenId: number;
}

/** A new ed25519 key in the form Concordium accounts use. */
export function newKey() {
  const pair = nacl.sign.keyPair();
  return { signKey: Buffer.from(pair.secretKey.slice(0, 32)).toString("hex"), verifyKey: Buffer.from(pair.publicKey).toString("hex") };
}

/**
 * The wallet's consent to act for an agent, as the registry takes it for a two-of-three wallet:
 * both signatures over the same bytes, serialized as Concordium account signatures.
 */
export async function leashedConsent(bytesHex: string, agentKey: string, guardKey: string): Promise<string> {
  const message = Uint8Array.from(Buffer.from(bytesHex, "hex")).buffer;
  const sign = async (key: string) => {
    const signature = (await buildAccountSigner(key).sign(message))[0]?.[0];
    if (!signature) throw new Error("the wallet did not sign");
    return signature;
  };
  // One credential (index 0) with two keys, each given as its index, scheme 0 (Ed25519) and signature.
  return `01` + `00` + `02` + `0000${await sign(agentKey)}` + `0100${await sign(guardKey)}`;
}

/** Reads a key file, writing it first if it is new. Saved before the account depends on it. */
export function keepKey<T extends WalletKey>(path: string, make: () => T): T {
  const existing = readJson<T>(path);
  if (existing) return existing;
  const made = make();
  writeSecretJson(path, made);
  return made;
}
