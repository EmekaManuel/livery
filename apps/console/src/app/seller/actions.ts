"use server";

import { field, run } from "../../lib/flash.ts";
import { SELLER_URL } from "../../lib/server.ts";

export async function fileIncident(form: FormData) {
  await run("/seller", async () => {
    const response = await fetch(`${SELLER_URL}/admin/incidents`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ receiptIds: form.getAll("receipt").map(Number), severity: Number(field(form, "severity")), reason: field(form, "reason") }),
    });
    const body = (await response.json()) as { tx?: string; error?: string; detail?: string };
    if (!response.ok || !body.tx) throw new Error(body.detail ?? body.error ?? "the seller could not file it");
    return { ok: "Incident filed on the Ledger.", tx: body.tx };
  });
}
