// Where the keys of scout's two-of-three wallet live. Each file would be on a different machine for real.
import { resolve } from "node:path";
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

/** Reads a key file, writing it first if it is new. Saved before the account depends on it. */
export function keepKey<T extends WalletKey>(path: string, make: () => T): T {
  const existing = readJson<T>(path);
  if (existing) return existing;
  const made = make();
  writeSecretJson(path, made);
  return made;
}
