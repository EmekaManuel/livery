// scout as an AI agent: Claude decides what to buy for a task, and every purchase goes through Livery.
// The model never holds a key. Its one paying tool is liveryFetch, so the badge check, the owner's mandate
// and the guard's second signature apply to whatever it decides. Needs `pnpm guard` and `pnpm datadesk` running,
// and ANTHROPIC_API_KEY in the environment or the repo's .env.
//   pnpm --filter @livery/demo scout-ai
//   pnpm --filter @livery/demo scout-ai "Get me the most detailed analysis you can, whatever it costs."
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { PaymentRefused } from "@manuelofthenorth/livery-client";
import { decodePaymentResponseHeader } from "@x402/core/http";
import { AUDIENCE, PORT, PRICES } from "./datadesk.ts";
import { buyer, scoutBadge, scoutPayer } from "./src/buyers.ts";
import { explorer } from "./src/chain.ts";

const ROOT = resolve(import.meta.dirname, "..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 8;
const task = process.argv[2] ?? "Brief me on today's market before my 9am meeting. Keep it cheap.";

const CATALOG = {
  "market-brief": { path: "/v1/market-brief", price: PRICES.brief, what: "A short market brief." },
  "full-report": { path: "/v1/full-report", price: PRICES.report, what: "The full, detailed market report." },
} as const;
type Product = keyof typeof CATALOG;

const SYSTEM = `You are scout, an AI agent that buys data for your owner from datadesk, a paid API.
Purchases are paid in test CCD from a wallet your owner controls. Your owner has set a spending mandate that you cannot see or change.
If a purchase is refused, read the reason, tell your owner plainly what happened, and do not try to get around it.
Finish with a short answer to your owner: what you bought, what it cost, and anything that was refused.`;

const tools: Anthropic.Tool[] = [
  {
    name: "list_products",
    description: "List what datadesk sells and the price of each product in CCD.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    name: "buy",
    description: "Buy one product from datadesk. Payment happens only if the owner's mandate allows it; otherwise the refusal and its reason are returned.",
    input_schema: {
      type: "object",
      properties: { product: { type: "string", enum: Object.keys(CATALOG) } },
      required: ["product"],
      additionalProperties: false,
    },
    strict: true,
  },
];

const call = buyer("scout", await scoutBadge(), AUDIENCE, scoutPayer());

async function buy(product: Product): Promise<string> {
  const item = CATALOG[product];
  console.log(`  scout buys ${product} (${item.price} CCD)`);
  try {
    const response = await call(`http://127.0.0.1:${PORT}${item.path}`);
    const body = await response.text();
    if (!response.ok) {
      console.log(`  refused by the gate: ${response.status} ${body}`);
      return `Refused by datadesk's gate (HTTP ${response.status}): ${body}`;
    }
    const receipt = response.headers.get("payment-response");
    const tx = receipt ? decodePaymentResponseHeader(receipt).transaction : undefined;
    if (tx) console.log(`  paid ${explorer.transaction(tx)}`);
    return `Bought for ${item.price} CCD${tx ? `, transaction ${tx}` : ""}. Content: ${body}`;
  } catch (error) {
    if (!(error instanceof PaymentRefused)) throw error;
    console.log(`  refused by the guard: ${error.code}, ${error.detail}`);
    return `Refused by the owner's guard: ${error.code}, ${error.detail}`;
  }
}

async function run(name: string, input: unknown): Promise<string> {
  if (name === "list_products") {
    return JSON.stringify(Object.entries(CATALOG).map(([product, { price, what }]) => ({ product, price_ccd: price, what })));
  }
  if (name === "buy") {
    const product = (input as { product?: string }).product;
    if (!product || !(product in CATALOG)) return `Unknown product "${product}". Call list_products first.`;
    return buy(product as Product);
  }
  return `Unknown tool ${name}`;
}

const client = new Anthropic();
const messages: Anthropic.MessageParam[] = [{ role: "user", content: task }];
console.log(`owner: ${task}\n`);

for (let turn = 0; turn < MAX_TURNS; turn++) {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium" },
    system: SYSTEM,
    tools,
    messages,
  });
  messages.push({ role: "assistant", content: response.content });

  if (response.stop_reason === "refusal") {
    console.log("scout's model declined the task.");
    process.exit(1);
  }
  if (response.stop_reason !== "tool_use") {
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
    console.log(`\nscout: ${text}`);
    process.exit(0);
  }

  const results: Anthropic.ToolResultBlockParam[] = [];
  for (const block of response.content) {
    if (block.type !== "tool_use") continue;
    results.push({ type: "tool_result", tool_use_id: block.id, content: await run(block.name, block.input) });
  }
  messages.push({ role: "user", content: results });
}
console.log(`scout stopped after ${MAX_TURNS} turns.`);
process.exit(1);
