import type { ExternalKey } from "@manuelofthenorth/livery-gate/protocol";
import nacl from "tweetnacl";
import { privateKeyToAccount } from "viem/accounts";

export interface AgentSigner {
  key: ExternalKey;
  /** Returns the signature as hex. */
  sign(message: Uint8Array): Promise<string>;
}

/** A Solana-style key: 64-byte ed25519 secret key. */
export function ed25519Signer(secretKey: Uint8Array, namespace: string): AgentSigner {
  const { publicKey } = nacl.sign.keyPair.fromSecretKey(secretKey);
  return {
    key: { namespace, key_type: "ed25519", public_key_hex: Buffer.from(publicKey).toString("hex") },
    sign: async (message) => Buffer.from(nacl.sign.detached(message, secretKey)).toString("hex"),
  };
}

/** An EVM key, signing with Ethereum personal-sign. */
export function evmSigner(privateKey: `0x${string}`, namespace = "eip155:1"): AgentSigner {
  const account = privateKeyToAccount(privateKey);
  return {
    key: { namespace, key_type: "secp256k1-uncompressed", public_key_hex: account.publicKey.slice(2) },
    sign: (message) => account.signMessage({ message: { raw: message } }),
  };
}
