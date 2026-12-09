// atlas: the agent with an Ethereum key buys the market brief. It signs Livery's challenge with Ethereum
// personal-sign and pays from its registered wallet. Run setup-atlas first; needs `pnpm datadesk` running.
//   pnpm --filter @livery/demo atlas            the 0.10 CCD market brief, inside the mandate
//   pnpm --filter @livery/demo atlas report     the 2.00 CCD report, over the 0.50 per-call cap
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { concordiumPayer, evmSigner, liveryFetch } from "@manuelofthenorth/livery-client";
import { createRegistry } from "@manuelofthenorth/livery-gate";
import { decodePaymentResponseHeader } from "@x402/core/http";
import { AUDIENCE, PORT } from "./datadesk.ts";
import { explorer } from "./src/chain.ts";
import { loadWallet } from "./src/wallet.ts";

const KEYS = resolve(import.meta.dirname, ".keys");
const { privateKey } = JSON.parse(readFileSync(resolve(KEYS, "atlas-evm.json"), "utf8")) as { privateKey: `0x${string}` };
const signer = evmSigner(privateKey, "eip155:11155111");
const agent = await createRegistry().call<{ token_address: string } | null>("agent_by_external_reference", {
  external_reference: { contract_address: { index: 12801, subindex: 0 }, kind: "Cis8", key: signer.key },
});
if (!agent) throw new Error("atlas is not registered; run setup-atlas first");

const call = liveryFetch({ badge: agent.token_address, audience: AUDIENCE, signer, pay: concordiumPayer(loadWallet(resolve(KEYS, "atlas-wallet.export"))) });
const path = process.argv[2] === "report" ? "/v1/full-report" : "/v1/market-brief";
const response = await call(`http://127.0.0.1:${PORT}${path}`);
console.log(response.status, await response.text());
const receipt = response.headers.get("payment-response");
if (receipt) console.log(`paid ${explorer.transaction(decodePaymentResponseHeader(receipt).transaction)}`);
process.exit(0);
