// datadesk: the demo seller. One route, guarded by Livery. Payment arrives in Milestone 3.
import { pathToFileURL } from "node:url";
import { livery, type LiveryOptions, type VerifiedAgent } from "@livery/gate";
import express from "express";

export const AUDIENCE = "api.datadesk.dev";
export const PORT = Number(process.env.DATADESK_PORT ?? 4021);

export function createDatadesk(options: Omit<LiveryOptions, "audience"> = {}) {
  const app = express();
  app.get("/v1/market-brief", livery({ audience: AUDIENCE, ...options }), (_req, res) => {
    const agent = res.locals.livery as VerifiedAgent;
    res.json({ brief: "Demo market brief: nothing here is real market data.", servedTo: agent.badge });
  });
  return app;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  createDatadesk({
    onVerdict: (e) => console.log(`${e.verdict.padEnd(15)} ${e.method} ${e.path}  badge ${e.badge}`),
  }).listen(PORT, "127.0.0.1", () => console.log(`datadesk on http://127.0.0.1:${PORT} (audience ${AUDIENCE})`));
}
