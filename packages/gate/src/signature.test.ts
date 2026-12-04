import nacl from "tweetnacl";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { challengeMessage, formatKeyHeader, parseKeyHeader, type ExternalKey } from "./protocol.ts";
import { verifySignature } from "./signature.ts";

const challenge = { nonce: "abc", audience: "api.datadesk.dev", method: "GET", path: "/v1/market-brief", expiry: 1_800_000_000 };
const badge = "JyP9XmttDjE6wuFaoSvNd";
const message = challengeMessage(challenge, badge);

describe("challenge message", () => {
  it("is the pipe-joined string, naming the badge", () => {
    expect(new TextDecoder().decode(message)).toBe("livery-handshake/v2|JyP9XmttDjE6wuFaoSvNd|abc|api.datadesk.dev|GET|/v1/market-brief|1800000000");
  });

  it("round trips the key header", () => {
    const key = { namespace: "solana:x", key_type: "ed25519", public_key_hex: "ab" };
    expect(parseKeyHeader(formatKeyHeader(key))).toEqual(key);
    expect(parseKeyHeader("solana:x;ed25519;zz")).toBeNull();
    expect(parseKeyHeader("solana:x;ed25519")).toBeNull();
  });
});

describe("verifySignature", () => {
  it("accepts a Solana-style ed25519 signature and nothing else", async () => {
    const pair = nacl.sign.keyPair();
    const key: ExternalKey = { namespace: "solana:x", key_type: "ed25519", public_key_hex: Buffer.from(pair.publicKey).toString("hex") };
    const signature = Buffer.from(nacl.sign.detached(message, pair.secretKey)).toString("hex");
    expect(await verifySignature(key, message, signature)).toBe(true);
    expect(await verifySignature(key, challengeMessage({ ...challenge, path: "/v1/other" }, badge), signature)).toBe(false);
    expect(await verifySignature(key, message, "00")).toBe(false);
  });

  it("accepts an Ethereum personal-sign signature for either public key form", async () => {
    const account = privateKeyToAccount(generatePrivateKey());
    const signature = await account.signMessage({ message: { raw: message } });
    const uncompressed = account.publicKey.slice(2);
    const parity = Number.parseInt(uncompressed.slice(-2), 16) % 2 === 0 ? "02" : "03";
    const forms = [
      ["secp256k1-uncompressed", uncompressed],
      ["secp256k1-compressed", parity + uncompressed.slice(2, 66)],
    ] as const;
    for (const [key_type, public_key_hex] of forms) {
      expect(await verifySignature({ namespace: "eip155:1", key_type, public_key_hex }, message, signature)).toBe(true);
    }
    const stranger = privateKeyToAccount(generatePrivateKey()).publicKey.slice(2);
    expect(await verifySignature({ namespace: "eip155:1", key_type: "secp256k1-uncompressed", public_key_hex: stranger }, message, signature)).toBe(false);
  });

  it("refuses unknown key types", async () => {
    expect(await verifySignature({ namespace: "x", key_type: "rsa", public_key_hex: "ab" }, message, "ab")).toBe(false);
  });
});
