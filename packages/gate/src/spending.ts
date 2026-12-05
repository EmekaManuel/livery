import Database from "better-sqlite3";

/** Daily totals per agent. Money is counted from the moment it is reserved, before it moves. */
export function createSpendStore(path = ":memory:") {
  const db = new Database(path);
  db.exec("CREATE TABLE IF NOT EXISTS spends (id INTEGER PRIMARY KEY AUTOINCREMENT, agent TEXT NOT NULL, day TEXT NOT NULL, micro INTEGER NOT NULL)");
  const total = db.prepare("SELECT COALESCE(SUM(micro), 0) AS micro FROM spends WHERE agent = ? AND day = ?");
  const insert = db.prepare("INSERT INTO spends (agent, day, micro) VALUES (?, ?, ?)");
  const remove = db.prepare("DELETE FROM spends WHERE id = ?");
  const dayOf = (now: number) => new Date(now * 1000).toISOString().slice(0, 10);
  const spentOn = (agent: string, now: number) => BigInt((total.get(agent, dayOf(now)) as { micro: number }).micro);

  const reserve = db.transaction((agent: string, amount: bigint, cap: bigint, now: number): number | null => {
    if (spentOn(agent, now) + amount > cap) return null;
    return Number(insert.run(agent, dayOf(now), Number(amount)).lastInsertRowid);
  });

  return {
    spentOn,
    /** Holds `amount` against today's cap. Null if it would not fit. */
    reserve: (agent: string, amount: bigint, cap: bigint, now: number) => reserve(agent, amount, cap, now),
    /** Gives a reservation back, for a payment that certainly did not happen. */
    release: (id: number) => void remove.run(id),
    close: () => void db.close(),
  };
}

export type SpendStore = ReturnType<typeof createSpendStore>;
