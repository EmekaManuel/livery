import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import bs58 from "bs58";
import nacl from "tweetnacl";

export const SOLANA_DEVNET = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

export interface AgentKey {
  secretKey: Uint8Array;
  /** The key as CIS-8 and the registry tools take it. */
  externalKey: { namespace: string; key_type: "ed25519"; public_key_hex: string };
  /** Solana address form of the public key. */
  address: string;
  sign(message: Uint8Array): Uint8Array;
}

export function agentKey(secretKey: Uint8Array): AgentKey {
  const { publicKey } = nacl.sign.keyPair.fromSecretKey(secretKey);
  return {
    secretKey,
    externalKey: { namespace: SOLANA_DEVNET, key_type: "ed25519", public_key_hex: Buffer.from(publicKey).toString("hex") },
    address: bs58.encode(publicKey),
    sign: (message) => nacl.sign.detached(message, secretKey),
  };
}

/** Reads a Solana-CLI style key file (JSON array of 64 bytes), creating it on first use. */
export function loadOrCreateAgentKey(path: string): AgentKey {
  try {
    return agentKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8")) as number[]));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const { secretKey } = nacl.sign.keyPair();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(Array.from(secretKey)), { mode: 0o600, flag: "wx" });
  return agentKey(secretKey);
}
