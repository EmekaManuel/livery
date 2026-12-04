# Livery

Every agent answers to someone. A gate for x402 APIs that checks a calling agent holds the key behind its
Concordium badge, keeps it inside its owner's spending limits, and lets the owner recall it. See [BUILD.md](BUILD.md).

Status: handshake, mandate limits, payment in test CCD and anchored receipts work against testnet. Incidents, the
owner console and recall from it are not built yet. See [docs/testnet.md](docs/testnet.md). Registry findings: [docs/mcp-notes.md](docs/mcp-notes.md).

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test
pnpm probe       # read-only calls against the Agent Registry MCP, testnet
```

## Set up the demo

Four testnet accounts, kept apart on purpose: the **owner** sets limits, **scout-wallet** pays (so the agent never
holds the key that could raise its own limits), **datadesk** sells and anchors receipts, and **facilitator** sponsors
the payment fee.

1. `cp .env.example .env`.
2. `pnpm --filter @livery/demo create-account <name>` for `owner`, `scout-wallet`, `datadesk` and `facilitator`
   (fictional identity from the test provider, plus faucet CCD). Set `OWNER_WALLET_EXPORT=demo/.keys/owner.export`.
3. `pnpm --filter @livery/demo setup-scout` simulates the next step; add `--submit` to send it.
4. When it asks, host `demo/out/agent-card.json` at a public URL, set `AGENT_CARD_URL`, and re-run.

Keys are created in `demo/.keys/` and are never committed.

## Run the demo cast

```sh
pnpm --filter @livery/demo datadesk                 # terminal 1
pnpm --filter @livery/demo scout                    # terminal 2: 200, pays 0.10 CCD
pnpm --filter @livery/demo scout report             # 403 MANDATE_EXCEEDED: 2.00 CCD, cap 0.50
pnpm --filter @livery/demo mallory                  # 403 BADGE_MISMATCH
curl -X POST http://127.0.0.1:4021/admin/anchor     # or wait 5 minutes
pnpm --filter @livery/demo verify-receipt 1         # checks a receipt against the root on chain
```

mallory needs its own account once: `create-account mallory`, then `setup-mallory --submit`.

## Selling through the gate

```ts
const gate = createPaywall({ audience: "api.datadesk.dev", payTo, facilitator });
app.get("/v1/market-brief", gate.paid({ price: "0.10" }), handler);
```

`livery({ audience })` is the same handshake without payment, for free routes.

1. The buyer calls with `X-Agent-Badge` and `X-Agent-Key: <namespace>;<key_type>;<public_key_hex>`.
2. The gate answers `402` with the x402 payment requirements and `{ livery: { nonce, audience, method, path, expiry } }`.
3. The buyer signs `livery-handshake/v1|nonce|audience|method|path|expiry` and retries with `X-Agent-Nonce`,
   `X-Agent-Signature` and the x402 payment. `ed25519` keys sign the raw bytes; `secp256k1` keys use Ethereum
   personal-sign.

`liveryFetch` from `@livery/client` does all of this:

```ts
const buy = liveryFetch({ badge, signer, audience: "api.datadesk.dev", pay: concordiumPayer(wallet) });
```

| Check, in order | Refusal |
|---|---|
| Signature matches the key and this request | `403 BAD_SIGNATURE` |
| Nonce is known, unused and unexpired | `403 NONCE_REUSED` |
| Key has an active CIS-8 binding | `403 NOT_BOUND` |
| Presented badge is an agent in our registry | `403 BADGE_MISMATCH` |
| That agent is not revoked | `403 REVOKED` |
| The key backs that agent, under the same owner | `403 BADGE_MISMATCH` |
| Agent Card matches its on-chain hash | `403 CARD_TAMPERED` |
| A payment is attached | `402 PAYMENT_REQUIRED` |
| Payment comes from the agent's registered wallet | `403 PAYER_MISMATCH` |
| Owner has not paused the agent | `403 PAUSED` |
| Mandate exists, is unexpired, allows this seller, and covers the price per call and per day | `403 MANDATE_EXCEEDED` |

Only then is the payment verified, the handler run and the payment settled. If the registry cannot be reached the gate
answers `503` and serves nothing.

Daily totals are kept by each seller's gate, so `maxPerDay` limits what an agent spends per seller, not across all
sellers. The balance of the agent's own wallet is the overall ceiling.

## Receipts

Every signed attempt on a paid route, allowed or refused, becomes a receipt: badge, owner, route, price, verdict, time,
response hash and settlement transaction. Every 5 minutes the gate writes the Merkle root of the new receipts to the
[Ledger contract](contracts/ledger/README.md), so a seller cannot quietly change its records afterwards.
`/admin/receipts`, `/admin/receipts/:id/proof` and `POST /admin/anchor` answer only direct local connections.
