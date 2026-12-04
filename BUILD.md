# Livery — build brief for Claude Code

Livery is a hackathon entry for the Concordium Trusted Agents Hackathon.
Final submission: **Wed 9 Dec 2026, 23:59 UTC**. Our target is 19:00 UTC that day.

**One line:** a badge says a verified human stands behind an agent. Livery proves *this caller is* that agent, keeps it inside its owner's spending limits, records what it did, and lets the owner recall it.

## Ground rules for Claude Code

- Work milestone by milestone (below). At the end of each one, run its "done when" check, show me the output, and **stop for my go-ahead**.
- **Never guess Concordium APIs.** Before using any Agent Registry tool, call the MCP server's `tools/list` and read the real input schemas. If the docs or the server disagree with this brief, the server wins. Tell me what changed.
- Testnet only. Never put mainnet keys or real funds anywhere. Keep secrets in `.env` (gitignored) and keep `.env.example` up to date.
- If you're blocked on an unknown (marked **UNKNOWN** below), stop and ask me. Don't invent a workaround.
- TypeScript (strict) everywhere except the one Rust contract. Use pnpm workspaces. Write small, readable files, not clever ones.

## What we're building

Five flows. Flows 1–3 are the gate; flows 4–5 are incident and recall.

1. **Owner setup (once per agent).** The owner binds the agent's Solana or EVM key to their Concordium account in CIS-8 (`build_cis8_canonical_bytes`, sign with the agent key, then `build_cis8_register`). They register the agent in CIS-8004 with `external_reference` pointing at that binding, plus an Agent Card (`build_agent_card`, then `build_agent_badge`). Finally they set a mandate in metadata under the key `livery.mandate`, e.g. `{"maxPerCall":"0.50","maxPerDay":"5.00","allow":["api.datadesk.dev"],"expires":"2026-12-31","paused":false}`.
2. **Handshake (every paid request).**
   - The agent sends `X-Agent-Badge` (Base58 token address) and `X-Agent-Key` (namespace, key type, public key).
   - The gate replies `402` with the x402 requirements plus a `livery` block: nonce, audience, method, path and a 60-second expiry.
   - The agent signs `livery-handshake/v1|nonce|audience|method|path|expiry` with its key and retries with the signature and the x402 payment header.
   - The gate checks these in order, stopping at the first failure:
     - the signature is valid and the nonce is unused and unexpired;
     - `owner_of_key` returns an account;
     - `agent_by_external_reference` returns the agent, and its token equals `X-Agent-Badge`;
     - `is_active` is true and `verify_agent_card` passes.
   - On failure the gate returns `403` with a code: `BAD_SIGNATURE`, `NONCE_REUSED`, `NOT_BOUND`, `BADGE_MISMATCH`, `REVOKED` or `CARD_TAMPERED`.
3. **Mandate, pay, record.** The gate reads `livery.mandate` with `get_metadata` and enforces the per-call cap, daily total (kept in SQLite), allowlist, expiry and `paused` flag (`MANDATE_EXCEEDED`, `PAUSED`). Then it settles the x402 payment and serves the response. Every verdict, including rejections, becomes a receipt (agent token, owner account, route, amount, verdict, timestamp, response hash). Every 5 minutes (and on `POST /admin/anchor` for the demo), the Merkle root of new receipts goes to the Ledger contract.
4. **Incident.** A seller files one from the console (reason, receipt IDs, severity). The gate files one automatically after 3 failed handshakes on one badge within 10 minutes, or on any mandate breach. Incidents are recorded on-chain with `fileIncident(agent, evidenceHash, severity)`.
5. **Recall.** The owner console lists incidents across `agents_by_owner`. The owner can respond with a signed note, pause (set `paused:true`) or revoke (`build_revoke`). Mandate changes and revokes go out as sponsored transactions. The agent's next request fails with `PAUSED` or `REVOKED`.

## Repo layout

```
livery/
  packages/gate/       @livery/gate     Express middleware: handshake, registry checks, mandate, x402, receipts, auto-incidents
  packages/client/     @livery/client   fetch wrapper for buyer agents (402 -> sign challenge -> pay -> retry) + MCP tool `paid_fetch`
  contracts/ledger/    Livery Ledger    Rust, concordium-std: anchorRoot(root,count), fileIncident(agent,evidenceHash,severity), resolveIncident(id,action); emits events
  apps/console/        Livery Console   Next.js: seller view (live verdicts, file incident) + owner view (my agents, incidents, mandate, pause, revoke)
  demo/                scout (buyer, Solana devnet key), datadesk (seller, paid GET /v1/market-brief), mallory (impostor replaying scout's badge)
  docs/PRODUCTION.md   path to mainnet
```

Libraries: `@x402/express`, `@x402/core`, `@x402/fetch`, `viem` (EVM signatures), `tweetnacl` (ed25519), `better-sqlite3`, `@concordium/web-sdk`, `@modelcontextprotocol/sdk`, `cargo concordium`.

Registry MCP: `https://agent-registry-mcp.concordium.com/mcp` (JSON-RPC over HTTP). For testnet, use `?network=testnet` on REST calls, or run the MCP service locally with `MCP_NETWORK=testnet`. Get testnet contract addresses from the `contract_info` tool (mainnet: CIS-8004 is 10082,0 and CIS-8 is 10081,0).

## UNKNOWNs (ask me before choosing)

1. **x402 settlement on Concordium testnet**, and which facilitator to use. Fallback: settle on Base Sepolia via the free `https://x402.org/facilitator` and keep identity, mandate, receipts and recall on Concordium.
2. **`setMetadata` access rules.** Fallback: store mandates in the Ledger contract, keyed by agent token, writable only by the agent's owner.
3. **Sponsored transactions in `@concordium/web-sdk`.** Fallback: the owner pays the fee in test CCD.
4. **Whether Concordium already offers proof-of-possession.** If it does, call theirs instead of ours.

## Milestones

| # | Milestone | Done when |
| --- | --- | --- |
| 0 | Scaffold the monorepo, `.env.example`, lint, test runner. Probe the MCP server: `tools/list`, then `contract_info` and `network_status` on testnet. Write the real schemas to `docs/mcp-notes.md`. | `pnpm test` passes; `docs/mcp-notes.md` lists real tool schemas |
| 1 | Script `demo/setup-scout.ts` covering flow 1, step by step, printing CCDExplorer links | scout shows Active, with its Solana key bound |
| 2 | Handshake in `gate` + signer in `client`; datadesk route guarded; no payment yet | scout gets 200; mallory gets 403 `BADGE_MISMATCH` (integration test) |
| 3 | Mandate + x402 + receipts; deploy Ledger to testnet; anchor roots | a paid call settles; a $2 call against the $0.50 cap gets `MANDATE_EXCEEDED`; the root shows in CCDExplorer |
| 4 | Incidents (manual + auto) + Console owner view with pause and revoke | after revoke, scout's next call gets `REVOKED` (integration test) |
| 5 | README quickstart (≤10 min), `docs/PRODUCTION.md`, `demo/run-demo.sh` playing the 3-minute script | a fresh clone runs the demo end to end |

Cut order if we're late: auto-incidents first, then sponsored transactions, then Merkle batching (anchor each receipt directly). **Never cut** the impostor rejection or the revoke.

## Brand (for the Console and README)

- **Name:** Livery. **Products:** Livery Gate, Livery Client, Livery Ledger, Livery Console.
- **Tagline:** Every agent answers to someone.
- **Fonts:** IBM Plex Serif 600 for headings, IBM Plex Sans for UI, IBM Plex Mono for codes and verdicts.
- **Colors (light / dark):**

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| surface | #F7F4EC | #0F1513 | page background |
| surface-raised | #FFFFFF | #18201D | cards |
| line | #DDD6C6 | #2C3632 | hairlines, borders |
| ink | #14201C | #EEF1EC | text |
| ink-muted | #4E5A55 | #A7B2AC | secondary text |
| vert | #1F4D3A | #6FB592 | primary buttons, brand |
| on-vert | #FFFFFF | #0F1513 | text on vert |
| or | #C8922A | #E0AE4F | chevron, highlights; never body text on light |
| or-ink | #8A5F12 | #E0AE4F | gold text |
| pass | #1E7A4C | #5CC98F | ALLOW verdicts |
| reject | #B3361F | #F07A63 | 403 verdicts |
| warn | #9A6A00 | #E8B54A | mandate near its limit, open incidents |

- **Radius:** 4 / 8 / 12px. **Spacing:** 4 / 8 / 16 / 24 / 40px. Use borders, not shadows, and no gradients.
- **Logo files** are in `brand/`. Use `livery-lockup.svg` in the Console header and `livery-mark.svg` for the favicon.
