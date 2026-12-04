# Livery

Every agent answers to someone. A gate for x402 APIs that checks a calling agent holds the key behind its
Concordium badge, keeps it inside its owner's spending limits, and lets the owner recall it. See [BUILD.md](BUILD.md).

Status: the handshake works against testnet; payment, mandate enforcement and recall are not built yet. See [docs/testnet.md](docs/testnet.md). Registry findings: [docs/mcp-notes.md](docs/mcp-notes.md).

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test
pnpm probe       # read-only calls against the Agent Registry MCP, testnet
```

## Set up the demo agent

1. `cp .env.example .env`. Set `OWNER_WALLET_EXPORT` to a Concordium **testnet** wallet export with test CCD, or run
   `pnpm --filter @livery/demo create-account` (fictional identity from the test provider, plus faucet CCD) and use
   `demo/.keys/owner.export`.
2. `pnpm --filter @livery/demo setup-scout` simulates the next step; add `--submit` to send it.
3. When it asks, host `demo/out/agent-card.json` at a public URL, set `AGENT_CARD_URL`, and re-run.

scout's Solana key is created in `demo/.keys/` on first run and is never committed.

## The handshake

```ts
app.get("/v1/market-brief", livery({ audience: "api.datadesk.dev" }), handler);
```

1. The buyer calls with `X-Agent-Badge` and `X-Agent-Key: <namespace>;<key_type>;<public_key_hex>`.
2. The gate answers `402` with `{ livery: { nonce, audience, method, path, expiry } }`.
3. The buyer signs `livery-handshake/v1|nonce|audience|method|path|expiry` and retries with `X-Agent-Nonce` and
   `X-Agent-Signature`. `ed25519` keys sign the raw bytes; `secp256k1` keys use Ethereum personal-sign.

| Check, in order | Refusal (`403`) |
|---|---|
| Signature matches the key and this request | `BAD_SIGNATURE` |
| Nonce is known, unused and unexpired | `NONCE_REUSED` |
| Key has an active CIS-8 binding | `NOT_BOUND` |
| Presented badge is an agent in our registry | `BADGE_MISMATCH` |
| That agent is not revoked | `REVOKED` |
| The key backs that agent, under the same owner | `BADGE_MISMATCH` |
| Agent Card matches its on-chain hash | `CARD_TAMPERED` |

If the registry cannot be reached the gate answers `503` and serves nothing.

## Run the demo cast

```sh
pnpm --filter @livery/demo datadesk   # terminal 1
pnpm --filter @livery/demo scout      # terminal 2
pnpm --filter @livery/demo mallory
```

mallory needs its own account once: `create-account mallory`, then `setup-mallory --submit`.
