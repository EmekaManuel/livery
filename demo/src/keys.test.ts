import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";
import { loadOrCreateAgentKey } from "./keys.ts";

describe("agent key file", () => {
  const path = join(mkdtempSync(join(tmpdir(), "livery-")), "keys", "agent.json");

  it("is created private and read back unchanged", () => {
    const first = loadOrCreateAgentKey(path);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(loadOrCreateAgentKey(path).externalKey).toEqual(first.externalKey);
  });

  it("signs messages that verify against the public key", () => {
    const key = loadOrCreateAgentKey(path);
    const message = Buffer.from("livery");
    const publicKey = Buffer.from(key.externalKey.public_key_hex, "hex");
    expect(nacl.sign.detached.verify(message, key.sign(message), publicKey)).toBe(true);
  });
});
