// datadesk: the demo seller. Two priced routes, guarded by Livery and paid in testnet CCD.
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  adminRoutes,
  createPaywall,
  createReceiptStore,
  createSpendStore,
  localFacilitator,
  type Anchorer,
  type IncidentDesk,
  type PaywallOptions,
  type VerifiedAgent,
} from "@manuelofthenorth/livery-gate";
import { HTTPFacilitatorClient } from "@x402/core/server";
import express from "express";
import { ledgerAnchorer, ledgerIncidents, ledgerProofs } from "./src/ledger.ts";
import { explorer } from "./src/chain.ts";
import { loadWallet } from "./src/wallet.ts";

export const AUDIENCE = "api.datadesk.dev";
export const PORT = Number(process.env.DATADESK_PORT ?? 4021);
export const PRICES = { brief: "0.10", report: "2.00" };
const NOTICE = "Demo content: nothing here is real market data.";

export function createDatadesk(options: Omit<PaywallOptions, "audience"> & { anchorer?: Anchorer; incidents?: IncidentDesk }) {
  const gate = createPaywall({
    audience: AUDIENCE,
    ...options,
    onReceipt: (receipt) => {
      options.onReceipt?.(receipt);
      void options.incidents?.observe(receipt);
    },
  });
  const served = (res: express.Response) => (res.locals.livery as VerifiedAgent).badge;
  const app = express();
  app.get("/v1/market-brief", gate.paid({ price: PRICES.brief, description: "Market brief" }), (_req, res) => {
    res.json({ brief: NOTICE, servedTo: served(res) });
  });
  app.get("/v1/full-report", gate.paid({ price: PRICES.report, description: "Full report" }), (_req, res) => {
    res.json({ report: NOTICE, servedTo: served(res) });
  });
  app.use("/admin", adminRoutes({ receipts: gate.receipts, anchorer: options.anchorer, incidents: options.incidents }));
  return app;
}

function main() {
  const root = resolve(import.meta.dirname, "..");
  if (existsSync(resolve(root, ".env"))) process.loadEnvFile(resolve(root, ".env"));
  const wallet = (variable: string, file: string) => loadWallet(resolve(root, process.env[variable] || `demo/.keys/${file}.export`));
  const seller = wallet("SELLER_WALLET_EXPORT", "datadesk");

  const data = resolve(root, "demo/out");
  mkdirSync(data, { recursive: true });
  const receipts = createReceiptStore(resolve(data, "receipts.sqlite"));
  const anchorer = ledgerAnchorer(receipts, seller);
  const proofs = ledgerProofs(seller, (evidence, tx) => {
    console.log(`proved impersonation by ${evidence.offender}\n    ${explorer.transaction(tx)}`);
  });
  const incidents = ledgerIncidents(seller, {
    receipts,
    path: resolve(data, "incidents.sqlite"),
    onFiled: (i) => console.log(`incident filed (${i.source === "auto" ? "automatically" : "by hand"}) against agent ${i.agent}: ${i.reason}\n    ${explorer.transaction(i.tx)}`),
  });
  const facilitator = process.env.FACILITATOR_URL
    ? new HTTPFacilitatorClient({ url: process.env.FACILITATOR_URL })
    : localFacilitator(wallet("FACILITATOR_WALLET_EXPORT", "facilitator"));

  createDatadesk({
    payTo: seller.account,
    facilitator,
    receipts,
    spending: createSpendStore(resolve(data, "spending.sqlite")),
    anchorer,
    incidents,
    onImpersonation: proofs?.report,
    onReceipt: (r) => {
      console.log(`#${r.id} ${r.verdict.padEnd(16)} ${r.route}  badge ${r.badge}`);
      if (r.tx) console.log(`    paid ${explorer.transaction(r.tx)}`);
    },
  }).listen(PORT, "127.0.0.1", () => {
    console.log(`datadesk on http://127.0.0.1:${PORT} (audience ${AUDIENCE})`);
    console.log(`prices: market-brief ${PRICES.brief} CCD, full-report ${PRICES.report} CCD`);
  });
  if (anchorer) anchorer.start();
  else console.log("LEDGER_INDEX is not set: receipts are kept locally and not anchored.");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
