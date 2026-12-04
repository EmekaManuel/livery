# Livery

Every agent answers to someone. A gate for x402 APIs that checks a calling agent holds the key behind its
Concordium badge, keeps it inside its owner's spending limits, and lets the owner recall it. See [BUILD.md](BUILD.md).

Status: scout is registered on testnet ([docs/testnet.md](docs/testnet.md)); Agent Card and mandate pending. Registry findings: [docs/mcp-notes.md](docs/mcp-notes.md).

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
