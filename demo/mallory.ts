// mallory: an impostor replaying scout's badge, signing with its own key.
import { AUDIENCE, PORT } from "./datadesk.ts";
import { buyer, scoutBadge } from "./src/buyers.ts";

const call = buyer("mallory", await scoutBadge(), AUDIENCE);
const response = await call(`http://127.0.0.1:${PORT}/v1/market-brief`);
console.log(response.status, await response.text());
