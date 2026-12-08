// scout: the demo buyer, paying datadesk with its own key, badge and wallet. Needs `pnpm guard` running.
//   pnpm --filter @livery/demo scout            the 0.10 CCD market brief, inside the mandate
//   pnpm --filter @livery/demo scout report     the 2.00 CCD report, over the 0.50 per-call cap
import { PaymentRefused } from "@manuelofthenorth/livery-client";
import { decodePaymentResponseHeader } from "@x402/core/http";
import { AUDIENCE, PORT } from "./datadesk.ts";
import { buyer, scoutBadge, scoutPayer } from "./src/buyers.ts";
import { explorer } from "./src/chain.ts";

const path = process.argv[2] === "report" ? "/v1/full-report" : "/v1/market-brief";
const call = buyer("scout", await scoutBadge(), AUDIENCE, scoutPayer());
const response = await call(`http://127.0.0.1:${PORT}${path}`).catch((error: unknown) => {
  if (!(error instanceof PaymentRefused)) throw error;
  console.log(`scout's guard would not pay: ${error.code}, ${error.detail}`);
  process.exit(1);
});
console.log(response.status, await response.text());
const receipt = response.headers.get("payment-response");
if (receipt) console.log(`paid ${explorer.transaction(decodePaymentResponseHeader(receipt).transaction)}`);
process.exit(0);
