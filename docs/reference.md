# Livery reference (gate, leash, judge, console)

Every agent answers to someone. A gate for x402 APIs that checks a calling agent holds the key behind its
Concordium badge, keeps it inside its owner's spending limits, and lets the owner recall it. See [BUILD.md](BUILD.md).

Status: handshake, mandate limits, payment in test CCD, anchored receipts, the two-key wallet, on-chain
impersonation proofs, incidents and the console work against testnet ([records](docs/testnet.md),
[registry findings](docs/mcp-notes.md), [path to mainnet](docs/PRODUCTION.md)).

## Quickstart

Under ten minutes, on Concordium testnet. You need [Node](https://nodejs.org) 22 or later and pnpm 10
(`corepack enable`). No Rust: the demo uses the deployed [Ledger](contracts/ledger/README.md). Your scout's Agent Card
needs a public URL: the quickstart can make an unlisted gist with the GitHub CLI (`gh auth login`), or you can host the
file anywhere and paste its address.

```sh
pnpm install
pnpm quickstart    # accounts, test CCD, scout's registration, the two-key wallet, the console build
pnpm demo          # the three-minute demo, one scene per Enter
```

`pnpm quickstart` asks before it creates anything. It makes five testnet accounts with fictional identities (owner,
scout's wallet, datadesk the seller, facilitator the fee sponsor, mallory the impostor), keeps their keys in
`demo/.keys/` (never committed), and can be run again: finished steps are skipped.

## Use it in your own project

```sh
npm install @manuelofthenorth/livery-gate @manuelofthenorth/livery-client @manuelofthenorth/livery-guard
```

Testnet only. The demo below runs from this repository.

## The demo

`pnpm demo` starts the guard, the seller and the owner's console (http://127.0.0.1:4023), then:

| Scene | What happens |
|---|---|
| 1 | scout, a buyer agent, pays 0.10 CCD for a market brief |
| 2 | scout asks for a 2.00 CCD report against a 0.50 cap: refused, and an incident goes on chain |
| 3 | mallory presents scout's badge with a key of its own: refused, and the Ledger contract verifies the proof |
| 4 | a thief with scout's wallet key tries to take the money: the chain and the guard refuse |
| 5 | the owner pauses scout, its next request fails, the owner resumes it |
| 6 | the seller anchors its receipts and one is checked against the chain |
| 7 | the owner reads the incidents about their agent |
| 8 | with `--revoke`: the owner revokes scout for good, and its next request fails |

`pnpm demo --auto` runs without pausing. After `--revoke`, run `pnpm quickstart` to register scout again under a new
badge.

## Checks

```sh
pnpm lint && pnpm typecheck && pnpm test
pnpm test:contract   # the Ledger contract; needs Rust and cargo-concordium
pnpm probe           # read-only calls against the Agent Registry MCP, testnet
```

## One step at a time

What the quickstart does, if you would rather do it yourself:

1. `cp .env.example .env`.
2. `pnpm --filter @livery/demo create-account <name>` for `owner`, `scout-wallet`, `datadesk`, `facilitator` and
   `mallory`. Set `OWNER_WALLET_EXPORT=demo/.keys/owner.export`.
3. `pnpm --filter @livery/demo setup-mallory --submit`.
4. `pnpm --filter @livery/demo setup-scout` simulates; add `--submit` to send. When it asks, host
   `demo/out/agent-card.json` at a public URL, set `AGENT_CARD_URL`, and run it again.
5. `pnpm --filter @livery/demo leash-scout`, then with `--submit`: scout's wallet now needs two of three keys (agent,
   guard, owner).

And each part of the demo on its own:

```sh
pnpm --filter @livery/demo datadesk                 # terminal 1
pnpm --filter @livery/demo guard                    # terminal 2: holds the second key of scout's wallet
pnpm --filter @livery/demo scout                    # terminal 3: 200, pays 0.10 CCD
pnpm --filter @livery/demo scout report             # 403 MANDATE_EXCEEDED: 2.00 CCD, cap 0.50
pnpm --filter @livery/demo mallory                  # 403 BADGE_MISMATCH, then datadesk proves it on chain
pnpm --filter @livery/demo thief                    # holds scout's stolen wallet key, and gets nothing
curl -X POST http://127.0.0.1:4021/admin/anchor     # or wait 5 minutes
pnpm --filter @livery/demo verify-receipt <number>  # checks a receipt against the root on chain
pnpm --filter @livery/demo owner incidents          # or: agents, pause, resume, revoke --yes
```

## The console

```sh
pnpm --filter @livery/console build && pnpm --filter @livery/console start    # http://127.0.0.1:4023
```

**My agents** is the owner's view: each agent's badge, wallet and mandate, with pause, revoke, and the incidents on
the Ledger about it. The owner can dismiss one, mark it remediated, or answer with a public note signed by their
account. These go out as sponsored transactions, so the owner pays no fee. **Selling** shows the gate's verdicts as
they happen and files incidents about chosen requests; the gate also files them itself after three failed handshakes
on one badge in ten minutes, or any mandate breach.

The console signs with the owner's wallet file, so it listens only on this machine and refuses other host names.
In production the owner would sign in their own Concordium wallet.

Revoking is permanent. To bring scout back, run `pnpm quickstart`: it registers a new agent with a new badge, waits
for the new Agent Card to be served (a gist takes a few minutes), then pins the card, sets the mandate and records the
two-key wallet with both signatures. By hand: `setup-scout --submit`, host the card, and run it again. Restart the guard
afterwards.

## Selling through the gate

```ts
const gate = createPaywall({ audience: "api.datadesk.dev", payTo, facilitator });
app.get("/v1/market-brief", gate.paid({ price: "0.10" }), handler);
```

`livery({ audience })` is the same handshake without payment, for free routes.

1. The buyer calls with `X-Agent-Badge` and `X-Agent-Key: <namespace>;<key_type>;<public_key_hex>`.
2. The gate answers `402` with the x402 payment requirements and `{ livery: { nonce, audience, method, path, expiry } }`.
3. The buyer signs `livery-handshake/v2|badge|nonce|audience|method|path|expiry` and retries with `X-Agent-Nonce`,
   `X-Agent-Signature` and the x402 payment. `ed25519` keys sign the raw bytes; `secp256k1` keys use Ethereum
   personal-sign.

`liveryFetch` from `@manuelofthenorth/livery-client` does all of this:

```ts
const pay = leashedPayer({ wallet: { account, agentKey }, guard: httpGuard(guardUrl) }); // or concordiumPayer(wallet)
const buy = liveryFetch({ badge, signer, audience: "api.datadesk.dev", pay });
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
| Owner has not paused the agent | `403 PAUSED` |
| Mandate exists, is unexpired, allows this seller (and its account, if payees are listed) and covers the price | `403 MANDATE_EXCEEDED` |
| A payment is attached | `402 PAYMENT_REQUIRED` |
| Payment comes from the agent's registered wallet | `403 PAYER_MISMATCH` |
| Today's total stays within the daily cap | `403 MANDATE_EXCEEDED` |

Only then is the payment verified, the handler run and the payment settled. If the registry cannot be reached the gate
answers `503` and serves nothing.

A seller's gate only counts what the agent spends with that seller. The count across all sellers is the guard's.

## The leash: a wallet the agent cannot empty

The agent's wallet is a Concordium account that needs two of three keys. The agent holds one. A separate guard process
holds the second and signs only a short-lived, sponsored CCD transfer that the agent has already signed, when the
agent is active, the wallet is still its registered one, and the mandate allows that payee (`payTo`), that amount and
today's total. The owner holds the third, to replace a key together with the guard.

So a stolen agent key moves nothing by itself: the chain refuses it, and the guard will only pay listed payees within
the caps. If the guard is down, the agent cannot pay.

## The judge: impersonation proven by the contract

A buyer's signature names the badge it claims. When a key bound to one account signs for another owner's agent, the
gate hands that signature to the [Ledger](contracts/ledger/README.md), which checks it on chain against both registries
and records an incident naming the signer's account. Nobody has to take the seller's word for it.

Limits: ed25519 keys only; the proof must be filed within 10 minutes; nothing can be proven about a revoked agent.

## Receipts

Every signed attempt on a paid route, allowed or refused, becomes a receipt: badge, owner, route, price, verdict, time,
response hash and settlement transaction. Every 5 minutes the gate writes the Merkle root of the new receipts to the
[Ledger contract](contracts/ledger/README.md), so a seller cannot quietly change its records afterwards.
`/admin/receipts`, `/admin/receipts/:id/proof` and `POST /admin/anchor` answer only direct local connections.
