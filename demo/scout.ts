// scout: the demo buyer, calling datadesk with its own key and badge.
import { AUDIENCE, PORT } from "./datadesk.ts";
import { buyer, scoutBadge } from "./src/buyers.ts";

const call = buyer("scout", await scoutBadge(), AUDIENCE);
const response = await call(`http://127.0.0.1:${PORT}/v1/market-brief`);
console.log(response.status, await response.text());
