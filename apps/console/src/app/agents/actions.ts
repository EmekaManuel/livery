"use server";

import { ACTIONS, OwnerRefused, type Action, type Mandate } from "@manuelofthenorth/livery-gate/console";
import { field, run } from "../../lib/flash.ts";
import { ownerDesk } from "../../lib/server.ts";

const list = (value: string) => value.split(/[\s,]+/).filter(Boolean);
const tokenId = (form: FormData) => Number(field(form, "tokenId"));

export async function saveMandate(form: FormData) {
  await run("/agents", async () => {
    const payTo = list(field(form, "payTo"));
    const mandate: Mandate = {
      maxPerCall: field(form, "maxPerCall"),
      maxPerDay: field(form, "maxPerDay"),
      allow: list(field(form, "allow")),
      expires: field(form, "expires"),
      paused: field(form, "paused") === "true",
      ...(payTo.length ? { payTo } : {}),
    };
    return { ok: "Mandate saved. It applies to the agent's next request.", tx: await ownerDesk().setMandate(tokenId(form), mandate) };
  });
}

export async function setPaused(form: FormData) {
  await run("/agents", async () => {
    const paused = field(form, "paused") === "true";
    return { ok: paused ? "Agent paused." : "Agent resumed.", tx: await ownerDesk().setPaused(tokenId(form), paused) };
  });
}

export async function revoke(form: FormData) {
  await run("/agents", async () => {
    if (field(form, "confirm") !== "revoke") throw new OwnerRefused('type "revoke" to confirm: this cannot be undone');
    return { ok: "Agent revoked. Its badge is retired.", tx: await ownerDesk().revoke(tokenId(form), field(form, "reason")) };
  });
}

export async function resolveIncident(form: FormData) {
  await run("/agents", async () => {
    const action = field(form, "action") as Action;
    if (!ACTIONS.includes(action)) throw new OwnerRefused("unknown answer");
    return { ok: `Incident marked ${action.toLowerCase()}.`, tx: await ownerDesk().resolve(Number(field(form, "id")), action) };
  });
}

export async function signNote(form: FormData) {
  await run("/agents", async () => ({ ok: "Note signed and recorded.", tx: await ownerDesk().note(Number(field(form, "id")), field(form, "note")) }));
}
