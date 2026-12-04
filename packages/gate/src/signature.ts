import nacl from "tweetnacl";
import { hashMessage, recoverPublicKey, type Hex } from "viem";
import type { ExternalKey } from "./protocol.ts";

/**
 * Checks a caller's signature against the key they presented. `ed25519` signs the raw bytes
 * (Solana style); `secp256k1-*` signs with Ethereum personal-sign. Other key types are refused.
 */
export async function verifySignature(key: ExternalKey, message: Uint8Array, signatureHex: string): Promise<boolean> {
  if (!/^(0x)?([0-9a-fA-F]{2})+$/.test(signatureHex)) return false;
  const signature = signatureHex.replace(/^0x/, "");
  try {
    if (key.key_type === "ed25519") {
      return nacl.sign.detached.verify(message, Buffer.from(signature, "hex"), Buffer.from(key.public_key_hex, "hex"));
    }
    if (key.key_type === "secp256k1-uncompressed" || key.key_type === "secp256k1-compressed") {
      const recovered = await recoverPublicKey({ hash: hashMessage({ raw: message }), signature: `0x${signature}` as Hex });
      const uncompressed = recovered.slice(2).toLowerCase(); // 04 || x || y
      if (key.key_type === "secp256k1-uncompressed") return uncompressed === key.public_key_hex.toLowerCase();
      const parity = Number.parseInt(uncompressed.slice(-2), 16) % 2 === 0 ? "02" : "03";
      return parity + uncompressed.slice(2, 66) === key.public_key_hex.toLowerCase();
    }
    return false;
  } catch {
    return false;
  }
}
