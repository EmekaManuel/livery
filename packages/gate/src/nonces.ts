import { randomBytes } from "node:crypto";
import Database from "better-sqlite3";
import type { Challenge } from "./protocol.ts";

/** Issued challenges. A nonce can be spent once, before it expires. */
export function createNonceStore(path = ":memory:") {
  const db = new Database(path);
  db.exec("CREATE TABLE IF NOT EXISTS nonces (nonce TEXT PRIMARY KEY, expiry INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)");
  const insert = db.prepare("INSERT INTO nonces (nonce, expiry) VALUES (?, ?)");
  const select = db.prepare("SELECT expiry FROM nonces WHERE nonce = ?");
  const spend = db.prepare("UPDATE nonces SET used = 1 WHERE nonce = ? AND used = 0 AND expiry >= ?");
  const purge = db.prepare("DELETE FROM nonces WHERE expiry < ?");

  return {
    issue(request: Pick<Challenge, "audience" | "method" | "path">, now: number, ttlSeconds: number): Challenge {
      purge.run(now - 3600);
      const challenge = { ...request, nonce: randomBytes(16).toString("hex"), expiry: now + ttlSeconds };
      insert.run(challenge.nonce, challenge.expiry);
      return challenge;
    },
    expiryOf(nonce: string): number | undefined {
      return (select.get(nonce) as { expiry: number } | undefined)?.expiry;
    },
    /** Atomically marks the nonce used. False if it was already used or has expired. */
    spend(nonce: string, now: number): boolean {
      return spend.run(nonce, now).changes === 1;
    },
    close: () => void db.close(),
  };
}

export type NonceStore = ReturnType<typeof createNonceStore>;
