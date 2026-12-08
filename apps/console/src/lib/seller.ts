// What the seller's gate reports on its local admin routes. Server side only.
import type { IncidentRecord, Receipt } from "@manuelofthenorth/livery-gate";
import { SELLER_URL } from "./server.ts";

async function admin<T>(path: string): Promise<T[] | null> {
  try {
    const response = await fetch(`${SELLER_URL}/admin/${path}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return response.ok ? ((await response.json()) as T[]) : null;
  } catch {
    return null;
  }
}

/** Each list is null when the seller does not answer. */
export async function sellerFeed() {
  const [receipts, incidents] = await Promise.all([admin<Receipt>("receipts"), admin<IncidentRecord>("incidents")]);
  return { receipts, incidents };
}
