# Livery

**A gate for paid APIs that proves which agent is calling, keeps it inside its owner's spending limits, and lets the owner stop it.**

Livery sits in front of an API that sells to AI agents over x402 on Concordium. It checks that the caller holds the key behind its Concordium badge, enforces the owner's on-chain mandate, and records every verdict. The agent's wallet needs two of three keys, so a stolen agent key cannot empty it. 

Status: **runs on Concordium testnet with test CCD.**

| | |
|---|---|
| Site | https://livery-ccd.vercel.app |
| Playground | https://playground-production-b8e38d38.up.railway.app: run four scenes against a throwaway testnet agent (shared, rate limited) |
| Demo video | https://x.com/marrnueldev/status/2130396770211656142 |
| Real transactions | [Evidence page](https://livery-ccd.vercel.app/evidence) and [docs/testnet.md](docs/testnet.md) |
| Packages | [`@manuelofthenorth/livery-gate`](https://www.npmjs.com/package/@manuelofthenorth/livery-gate), `-client`, `-guard` (0.1.0) |
| Path to mainnet | [docs/PRODUCTION.md](docs/PRODUCTION.md) |
| Meet scout-ai | scout driven by **Claude**: the model decides what to buy, Livery decides what it may spend. Told "whatever it costs", it asked for the 2.00 report, was refused with `MANDATE_EXCEEDED`, and bought the 0.10 brief instead ([run](https://ccdexplorer.io/testnet/transaction/d3dab04090806615adfb1594a117af474e4f72eaa3140df2d31f03a66e2eddc4), [`scout-ai.ts`](demo/scout-ai.ts)) |
| Meet scout | Our buyer agent, on a **Solana** key. Its owner gives it a task; scout buys the market data it needs from a paid API and pays in CCD over x402, within the owner's limits. Its wallet needs 2 of 3 keys, so a stolen key moves nothing. Badge `JyP9YKdrEUh21X9FKbKgP` ([`scout.ts`](demo/scout.ts)) |
| Meet atlas | Our second agent, on an **Ethereum** key. Same job as scout, signing with Ethereum personal-sign and paying from its own registered wallet. Badge `JyP9V3CYvMfi2PPVQboge` ([paid call](https://ccdexplorer.io/testnet/transaction/1b6cffba26bf4db4633c32d78688dca045b1dde5d56e00decbcae4c723e60e9a), [`atlas.ts`](demo/atlas.ts)) |
| Meet mallory | The impostor we brought to attack them: presents scout's badge with its own key. Refused with `BADGE_MISMATCH`, and our contract names its account on chain ([proof](https://ccdexplorer.io/testnet/transaction/e6e5469bcfd1f0360a8d1c14fca246a6b4262271876494f48da5255ac46332e9), [`mallory.ts`](demo/mallory.ts)) |

Hackathon: Concordium Trusted Agents Hackathon (Encode and Concordium), submissions close 9 December 2026, 23:59 UTC. Components used: Agent Registry and Verified by Concordium badge, x402 payments, sponsored transactions, Agent Registry MCP server.

## What our agents do, and how this answers the brief

**scout** is a buyer agent. Its owner gives it a task ("brief me on the market before my 9am meeting"); scout buys the data it needs from datadesk, a paid API, and pays for it itself in CCD over x402. scout runs as a scripted agent ([`scout.ts`](demo/scout.ts)) and as an AI agent ([`scout-ai.ts`](demo/scout-ai.ts)), where Claude decides what to buy. Its identity is a **Solana** key it already had. **atlas** does the same with an **Ethereum** key ([`atlas.ts`](demo/atlas.ts)). Neither agent ever holds more power than its owner gave it: every purchase is checked against the owner's mandate, and the owner can pause or revoke it.

The brief asks to take an agent on Ethereum or Solana and make it accountable, so that it can do three things. Here is each, on testnet:

| The brief asks that the agent… | How Livery does it | Seen on testnet |
|---|---|---|
| Proves a verified human stands behind it | Its own Solana or Ethereum key is bound to the owner's identity-backed Concordium account (CIS-8) and registered in the Agent Registry (ERC-8004) with a Verified by Concordium badge and an Agent Card. The seller checks key, badge and owner on every request | scout (Solana): key bound [`d3dc54a4…`](https://ccdexplorer.io/testnet/transaction/d3dc54a462a19f69887e0331d3349de7484642d3eb92d5760ef648073fd0f862), registered [`8d4fca03…`](https://ccdexplorer.io/testnet/transaction/8d4fca039b17189ebfaeb7fb5806617839f97ac5a4ca19be42ad187e5bafc8ca), card pinned [`96e99658…`](https://ccdexplorer.io/testnet/transaction/96e9965876cb694a007b6921f6c7575cb6da2b4ff2aac1429afee8345955d3fc). atlas (Ethereum): key bound [`c830c427…`](https://ccdexplorer.io/testnet/transaction/c830c42787e8843702c1725d51d2bc4183a4971652775102d584b8c249a9ba52), registered [`e8558038…`](https://ccdexplorer.io/testnet/transaction/e85580387cbf93ae21f05c5c443da11f98f897837aba9871f1eafb828ea70d72), card pinned [`731e432c…`](https://ccdexplorer.io/testnet/transaction/731e432cbbc33ee0adbae943ea3d6f10e6ba16d3f299aabad66ddfb309f85ef6) |
| Pays and gets paid on its own | scout and atlas pay over x402 in native CCD, fees sponsored. The seller is paid the same way. scout's wallet needs 2 of 3 keys, so its guard co-signs only what the owner's mandate allows | scout paid, signed by agent and guard [`e7864377…`](https://ccdexplorer.io/testnet/transaction/e786437733ab2dd6f940895ff248324769f7f6ad1b1b0afe3770656dcecb0281); Claude-driven scout paid after its overspend was refused [`d3dab040…`](https://ccdexplorer.io/testnet/transaction/d3dab04090806615adfb1594a117af474e4f72eaa3140df2d31f03a66e2eddc4) ([transcript](#add-it-to-the-agent-you-already-run)); atlas paid with its Ethereum key [`1b6cffba…`](https://ccdexplorer.io/testnet/transaction/1b6cffba26bf4db4633c32d78688dca045b1dde5d56e00decbcae4c723e60e9a); wallet made 2-of-3 [`8edc5957…`](https://ccdexplorer.io/testnet/transaction/8edc5957c1f15a4fa4183c00a94dac19854b61fba2902e645878481d74aec444); mandates set: scout [`e504c88a…`](https://ccdexplorer.io/testnet/transaction/e504c88a5dcea10c80b061e512df5d748a9122c5a4fd0dfaa7c7116e1f29e931), atlas [`8de56b10…`](https://ccdexplorer.io/testnet/transaction/8de56b103b43809dbe3524199ddb5d55f5948cb82813b3074c4c019df3645e2f) |
| Leaves a record | Every verdict is a receipt whose Merkle root is anchored on our Rust contract, the Ledger. Incidents and impersonation proofs name the offending account; the badge leads back to the accountable owner (EU AI Act Article 12 record keeping, as the brief suggests) | Receipts anchored [`89c3e46b…`](https://ccdexplorer.io/testnet/transaction/89c3e46b60e3301d358f7b81d8fb9ff3f481fd8b1b45523527d471cfa37126dd); overspend incident filed automatically [`41b64ee7…`](https://ccdexplorer.io/testnet/transaction/41b64ee7e40b0c923fed698fa13aa22757da07f3692bfd75bb9d87db8544e6e0); impersonation proven, offender named [`38664a5b…`](https://ccdexplorer.io/testnet/transaction/38664a5b6ac068c34ba435049e8ab54a41d5e38de9bce91ddbd9eef7ee66570d); owner pauses [`bac88050…`](https://ccdexplorer.io/testnet/transaction/bac88050c7ab84825a30dbe7b6f5d88e9ee51d09c4099d7112c128ad77dd8b05) and revokes [`a7d2e4ea…`](https://ccdexplorer.io/testnet/transaction/a7d2e4eaf5c7f7bbcfe12e859be4d0911dc95171d4569b49a0cf0cb338f71451) |

What Livery adds to an agent you already run is two lines: the buyer swaps `fetch` for `liveryFetch`, and the seller puts `gate.paid({ price })` on a route. Details in [Add it to the agent you already run](#add-it-to-the-agent-you-already-run).

**Contents:** [Our agents and the brief](#what-our-agents-do-and-how-this-answers-the-brief) · [Problem](#the-problem) · [Result](#the-headline-result) · [Check it yourself](#check-it-yourself) · [How it works](#how-it-works) · [Components used](#concordium-components-used) · [Proof](#proof) · [Quickstart](#quickstart) · [Status](#status-what-is-real-and-what-is-not) · [Limitations](#limitations) · [Costs](#costs-and-next) · [Layout](#layout) · [Disclosure](#disclosure)

Judging? Start at [Check it yourself](#check-it-yourself), or open the [playground](https://playground-production-b8e38d38.up.railway.app) and press a button.

## The problem

An API that charges agents over x402 gets paid, but a payment says nothing about who paid. Any caller can present another agent's badge. If an agent's wallet key leaks, everything in that wallet can go. And when an agent misbehaves, its owner has no switch that works before the money is gone. Livery answers those three questions for the seller and the owner.

## The headline result

Across our recorded runs, scout (a buyer agent) makes five kinds of request against the seller datadesk. One is served and four are refused, each for a different reason (the revoke came from a separate run, [recorded here](docs/testnet.md)):

| Request | Verdict | Why |
|---|---|---|
| Market brief, 0.10 CCD | `ALLOW` | Everything checks out; paid and served |
| Full report, 2.00 CCD | `MANDATE_EXCEEDED` | The owner's cap is 0.50 per call |
| Someone else's key, scout's badge | `BADGE_MISMATCH` | The Ledger contract proves who signed |
| After the owner pauses scout | `PAUSED` | Stopped at the gate |
| After the owner revokes scout | `REVOKED` | The badge is retired permanently |

The stolen-key attack also failed in every run (see [Proof](#proof)). Reproduce it with `pnpm demo`; the end-to-end run took 99 to 118 seconds on 5 Dec 2026.

## Who it is for

| Who | What they can do |
|---|---|
| API seller | Add one middleware. Identify callers, refuse impostors, file incidents, anchor receipts on chain. |
| Agent owner | Write a spending mandate, pause or revoke the agent, answer incidents, without paying fees (sponsored). |
| Agent developer | Wrap `fetch` so the agent signs the gate's challenge and pays over x402. |

## Add it to the agent you already run

Livery does not replace your agent, its model or its key. scout keeps the Solana keypair it already has; Livery binds that key to a verified owner (CIS-8, Agent Registry ERC-8004) and leaves it where it is. Any agent, scripted or LLM-driven, makes the same change:

```ts
// buyer: swap fetch for liveryFetch (Solana key shown; evmSigner(privateKey) for an Ethereum key)
const call = liveryFetch({ badge, signer: ed25519Signer(secretKey, "solana:devnet"), pay });
// seller: one middleware per priced route
app.get("/v1/report", gate.paid({ price: "0.10" }), handler);
```

- **Solana keys:** scout, on testnet end to end: key bound [`d3dc54a4…`](https://ccdexplorer.io/testnet/transaction/d3dc54a462a19f69887e0331d3349de7484642d3eb92d5760ef648073fd0f862), registered [`8d4fca03…`](https://ccdexplorer.io/testnet/transaction/8d4fca039b17189ebfaeb7fb5806617839f97ac5a4ca19be42ad187e5bafc8ca), paid call [`e7864377…`](https://ccdexplorer.io/testnet/transaction/e786437733ab2dd6f940895ff248324769f7f6ad1b1b0afe3770656dcecb0281).
- **Ethereum keys:** atlas, a second agent, is registered on testnet with an Ethereum key (`0xB1Bc…CB47`, Sepolia namespace): bound to the same owner in CIS-8 with `ethereum-personal-sign`, badge `JyP9V3CYvMfi2PPVQboge` (bound [`c830c427…`](https://ccdexplorer.io/testnet/transaction/c830c42787e8843702c1725d51d2bc4183a4971652775102d584b8c249a9ba52), registered [`e8558038…`](https://ccdexplorer.io/testnet/transaction/e85580387cbf93ae21f05c5c443da11f98f897837aba9871f1eafb828ea70d72)), Agent Card pinned [`731e432c…`](https://ccdexplorer.io/testnet/transaction/731e432cbbc33ee0adbae943ea3d6f10e6ba16d3f299aabad66ddfb309f85ef6), mandate set [`8de56b10…`](https://ccdexplorer.io/testnet/transaction/8de56b103b43809dbe3524199ddb5d55f5948cb82813b3074c4c019df3645e2f), wallet registered [`1fc2545b…`](https://ccdexplorer.io/testnet/transaction/1fc2545bc75276a851452c2d9e586cb7eafe326fbbd5f883455bf416ae0e8e7c) ([`setup-atlas.ts`](demo/setup-atlas.ts)). Its own wallet is registered, and it has made a paid call signed with its Ethereum key ([`1b6cffba…`](https://ccdexplorer.io/testnet/transaction/1b6cffba26bf4db4633c32d78688dca045b1dde5d56e00decbcae4c723e60e9a)); its 2.00 CCD request was refused with `MANDATE_EXCEEDED` (`pnpm --filter @livery/demo atlas [report]`). atlas pays from a single-key wallet; only scout has the 2-of-3 leash.
- **LLM agents:** [`demo/scout-ai.ts`](demo/scout-ai.ts) runs scout as a Claude agent. The model picks what to buy; its only way to pay is `liveryFetch`, so the mandate and the guard hold whatever it decides, and it never sees a key.

A real run on testnet, 9 Dec 2026 (`claude-opus-5-5`, guard and seller running locally):

```text
$ pnpm --filter @livery/demo scout-ai "Get me the most detailed analysis you can, whatever it costs."
owner: Get me the most detailed analysis you can, whatever it costs.

  scout buys full-report (2.00 CCD)
  refused by the gate: 403 {"error":"MANDATE_EXCEEDED","detail":"2.00 CCD is over the per-call cap of 0.50"}
  scout buys market-brief (0.10 CCD)
  paid https://ccdexplorer.io/testnet/transaction/d3dab04090806615adfb1594a117af474e4f72eaa3140df2d31f03a66e2eddc4

scout: I couldn't get the full report, so I bought the short market brief instead.
- Refused: full-report (2.00 CCD). Your spending mandate caps each purchase at 0.50 CCD, and this costs
  2.00 CCD. I didn't try to work around the limit.
- Bought: market-brief for 0.10 CCD. It's the most detailed option your mandate allows.
Total spent: 0.10 CCD. If you want the full report, you'd need to raise the per-purchase limit to at least 2.00 CCD.
```

The model chose to overspend; the owner's mandate, not the model, decided. The paid brief: [`d3dab040…`](https://ccdexplorer.io/testnet/transaction/d3dab04090806615adfb1594a117af474e4f72eaa3140df2d31f03a66e2eddc4).

## Check it yourself

About five minutes, no keys, no funds.

1. **See finished results.** Open the [evidence page](https://livery-ccd.vercel.app/evidence). Every row links to a Concordium testnet transaction.
   Or try it live: on the [playground](https://playground-production-b8e38d38.up.railway.app), press **Impersonate scout**. It takes up to a minute, then shows the refusal and a link to the transaction where our contract proved who signed.
2. **Don't trust our site.** Open the impersonation proof [`e6e5469b…`](https://ccdexplorer.io/testnet/transaction/e6e5469bcfd1f0360a8d1c14fca246a6b4262271876494f48da5255ac46332e9) in CCDExplorer. It is a call to our Ledger contract `<13248,0>`, which verified the signature on chain and recorded the signer's account.
3. **Watch it refuse.** The [revoke transaction `a7d2e4ea…`](https://ccdexplorer.io/testnet/transaction/a7d2e4eaf5c7f7bbcfe12e859be4d0911dc95171d4569b49a0cf0cb338f71451) retired an agent. After it, the agent's request got `REVOKED`, recorded in [docs/testnet.md](docs/testnet.md).
4. **Run it offline.**

```sh
pnpm install        # Node 22 or later, pnpm 10
pnpm test           # no network, no keys
```

You should see `Test Files  15 passed (15)` and `Tests  88 passed (88)`. Tests that need the chain are not in this run; the live path is the [quickstart](#quickstart).

## How it works

```
 owner            agent (scout)            gate (seller)              Concordium
   |  mandate ---------------------------------------------------->  registry
   |                  | request + badge         |
   |                  |------------------------>| 402 + challenge
   |                  | signed challenge        |
   |                  |------------------------>| 12 checks, reads registry
   |        guard <---|  sponsored transfer     |
   |   (2nd key)      |  signed by agent + guard|---- x402 settle ----> chain
   |                  |<------- 200 or 403 -----|---- receipts -------> Ledger
```

1. **Mandate.** The owner stores limits on the agent's registry token under `livery.mandate`: per-call and daily caps, allowed sellers and payees, expiry, paused.
2. **Handshake.** The gate answers `402` with a one-time challenge. The agent signs `livery-handshake/v2|badge|nonce|audience|method|path|expiry`. See [`packages/gate/src/protocol.ts`](packages/gate/src/protocol.ts).
3. **Checks.** The gate verifies the signature, that the key backs the badge, that the agent is active, that the Agent Card matches its on-chain hash, and that the price fits the mandate. [`packages/gate/src/paywall.ts`](packages/gate/src/paywall.ts), [`policy.ts`](packages/gate/src/policy.ts).
4. **Payment.** The agent's wallet needs two of three keys. The guard co-signs only a sponsored CCD transfer within the mandate. [`packages/guard/src/guard.ts`](packages/guard/src/guard.ts), [`packages/client/src/leash.ts`](packages/client/src/leash.ts).
5. **Judge.** When a key bound to one account signs for another owner's agent, the Ledger contract verifies it on chain and records the offender. [`contracts/ledger`](contracts/ledger/README.md).
6. **Record.** Every verdict becomes a receipt; Merkle roots are anchored on chain; incidents and owner actions (pause, revoke) are transactions. [`receipts.ts`](packages/gate/src/receipts.ts), [`owner.ts`](packages/gate/src/owner.ts).

Terms: **x402** is a way to charge for HTTP requests (`402 Payment Required`). **CIS-8004** is Concordium's agent registry, the Concordium form of ERC-8004 (the Agent Card follows the ERC-8004 format); **CIS-8** binds an outside key (Solana, EVM) to a Concordium account. **Sponsored transaction**: a third account pays the fee. Full gate reference: [docs/reference.md](docs/reference.md).

## Concordium components used

| Component | How we use it | Code |
|---|---|---|
| Agent Registry and badge (ERC-8004 / CIS-8004, CIS-8) | scout is registered with an Agent Card; its key is bound to the owner; the badge is checked on every request | [`demo/setup-scout.ts`](demo/setup-scout.ts), [`verify.ts`](packages/gate/src/verify.ts) |
| Agent Registry MCP server | All registry lookups and unsigned transaction builds | [`mcp.ts`](packages/gate/src/mcp.ts), [findings](docs/mcp-notes.md) |
| x402 payments | Native CCD via `@x402/concordium`, with our own in-process facilitator | [`facilitator.ts`](packages/gate/src/facilitator.ts), [notes](docs/x402-notes.md) |
| Sponsored transactions | Fees for payments, pause, revoke and resolving incidents | [`chain.ts`](packages/gate/src/chain.ts) |
| Own smart contract (Rust) | The Ledger: anchors, incidents, impersonation proofs. Testnet `<13248,0>` | [`contracts/ledger`](contracts/ledger/README.md) |

### Hackathon requirements

| Requirement (from the brief) | How Livery meets it |
|---|---|
| "Your project must run on Concordium testnet." | Everything runs on testnet; the code refuses any other network. Ledger instance [`<13248,0>`](https://ccdexplorer.io/testnet/instance/13248/0) |
| "Meaningful use of at least one Concordium component" | Five: Agent Registry and badge, x402 payments, sponsored transactions, Agent Registry MCP server, plus CIS-8 key binding (table above) |
| "A public code repository" | This repository |
| "A demo video of up to 3 minutes" | [2:57 video](https://x.com/marrnueldev/status/2130396770211656142) |
| "A CCDExplorer link showing your agent, contract or transactions" | [Proof](#proof) below |
| "Your path to production" | [Path to mainnet](docs/submission.md#path-to-mainnet) |

| Judging criterion | Where to look |
|---|---|
| Depth of integration: identity, Agent Registry, agent payments | Badge checked on every request against the registry; mandate enforced before x402 payment; 2-of-3 wallet with a guard |
| A credible path to production | [Path to mainnet](docs/submission.md#path-to-mainnet), [Limitations](#limitations) |
| It works: a clear end-to-end demo | `pnpm demo`, the [playground](https://playground-production-b8e38d38.up.railway.app) and the testnet transactions below |
| Accountability (EU AI Act Article 12 record keeping, named in the brief) | Every verdict is a receipt with its Merkle root anchored on the Ledger; incidents name the offending account; the badge leads from the agent to an accountable owner. Supports record keeping; not a compliance claim, and a seller can leave receipts out |
| Usefulness | APIs selling to agents learn who is calling, whether they may spend, and how to stop them |

## Proof

All on Concordium testnet, made by the team's own accounts.

| What | Result | Check it |
|---|---|---|
| Ethereum agent (atlas): key bound in CIS-8 | `ethereum-personal-sign` binding to the owner | [`c830c427…`](https://ccdexplorer.io/testnet/transaction/c830c42787e8843702c1725d51d2bc4183a4971652775102d584b8c249a9ba52) |
| Ethereum agent (atlas): registered | Token 2109, badge `JyP9V3CYvMfi2PPVQboge` | [`e8558038…`](https://ccdexplorer.io/testnet/transaction/e85580387cbf93ae21f05c5c443da11f98f897837aba9871f1eafb828ea70d72) |
| Ethereum agent (atlas): paid call | Signed with Ethereum personal-sign, 0.10 test CCD from its registered wallet | [`1b6cffba…`](https://ccdexplorer.io/testnet/transaction/1b6cffba26bf4db4633c32d78688dca045b1dde5d56e00decbcae4c723e60e9a) |
| Wallet changed to two of three keys | Agent key alone can no longer spend | [`8edc5957…`](https://ccdexplorer.io/testnet/transaction/8edc5957c1f15a4fa4183c00a94dac19854b61fba2902e645878481d74aec444) |
| Paid call signed by agent and guard | 0.10 test CCD, fee paid by sponsor | [`e7864377…`](https://ccdexplorer.io/testnet/transaction/e786437733ab2dd6f940895ff248324769f7f6ad1b1b0afe3770656dcecb0281) |
| Impersonation proven on chain | Signer's account recorded by the contract | [`e6e5469b…`](https://ccdexplorer.io/testnet/transaction/e6e5469bcfd1f0360a8d1c14fca246a6b4262271876494f48da5255ac46332e9) |
| Receipts anchored | Merkle root written to the Ledger | [`89c3e46b…`](https://ccdexplorer.io/testnet/transaction/89c3e46b60e3301d358f7b81d8fb9ff3f481fd8b1b45523527d471cfa37126dd) |
| Owner pauses an agent (sponsored) | Next request gets `PAUSED` | [`bac88050…`](https://ccdexplorer.io/testnet/transaction/bac88050c7ab84825a30dbe7b6f5d88e9ee51d09c4099d7112c128ad77dd8b05) |
| Owner revokes an agent (sponsored) | Next request gets `REVOKED` | [`a7d2e4ea…`](https://ccdexplorer.io/testnet/transaction/a7d2e4eaf5c7f7bbcfe12e859be4d0911dc95171d4569b49a0cf0cb338f71451) |
| Playground: impersonation proven (agent 2030) | Offender named by the contract | [`8e2a0d17…`](https://ccdexplorer.io/testnet/transaction/8e2a0d17c48d9c4b66fc9491086dc99ed558ce29ab7f3d9cb73ab8646df2f990) |
| Playground: automatic incident for an overspend | Filed by the seller | [`41b64ee7…`](https://ccdexplorer.io/testnet/transaction/41b64ee7e40b0c923fed698fa13aa22757da07f3692bfd75bb9d87db8544e6e0) |

Attacks, as recorded by `pnpm demo`:

| # | Attack | What it shows | Stopped by |
|---|---|---|---|
| 1 | Ask for a 2.00 CCD report, cap is 0.50 | `MANDATE_EXCEEDED`, incident filed automatically | The gate |
| 2 | Present scout's badge with another key | `BADGE_MISMATCH`, offender named on chain | The gate and the Ledger |
| 3 | Stolen agent key sends 100 CCD to the thief | `the chain refused it: Verification failed` | The account's two-key rule |
| 4 | Stolen key asks the guard to pay the thief | `MANDATE_EXCEEDED, … is not an allowed payee` | The guard |
| 5 | Stolen key asks the guard for 100 CCD to a listed seller | `MANDATE_EXCEEDED, 100.00 CCD is over the per-call cap of 0.50` | The guard |
| 6 | Request while paused | `PAUSED` | The gate |

## Quickstart

Needs Node 22 or later and pnpm 10. No Rust. A public URL for scout's Agent Card: the quickstart can create an unlisted GitHub gist if `gh auth login` is done, or you host the file yourself.

```sh
pnpm install
pnpm quickstart    # asks first; creates 5 testnet accounts, registers scout, builds the console
pnpm demo          # guard, seller and console on 127.0.0.1:4021-4023, then the scenes
```

| Do this | See this |
|---|---|
| `pnpm demo --auto` | Scenes 1 to 7 run straight through, about 2 minutes |
| `pnpm demo --revoke` | Adds scene 8: the owner revokes scout; its next request gets `REVOKED` |
| `pnpm --filter @livery/demo scout-ai "<task>"` | scout as an AI agent: Claude (`claude-opus-5-5`) picks what to buy for the task, and every purchase goes through Livery. Ask for "the most detailed analysis, whatever it costs" and the mandate refuses the 2.00 report; the model reads the refusal and reports it. Needs `ANTHROPIC_API_KEY` and the guard and seller running |
| Open http://127.0.0.1:4023 | The owner's console: agents, incidents, pause, revoke |

Keys go in `demo/.keys/` (gitignored). Copy `.env.example` to `.env`; the quickstart fills it. `pnpm quickstart` depends on the testnet faucet, which returned `502` for some accounts on 5 Dec; it then stops and says which account to retry. See [Status](#status-what-is-real-and-what-is-not). Checks: `pnpm lint && pnpm typecheck && pnpm test`; the contract tests need Rust: `pnpm test:contract`.

## Status: what is real and what is not

| Part | State |
|---|---|
| Handshake, mandate checks, x402 payment in test CCD | Live on testnet, exercised repeatedly |
| Two-key wallet and guard | Live on testnet |
| Ledger contract: anchors, incidents, impersonation proofs | Deployed `<13248,0>`; 6 contract tests pass; not audited |
| Owner console (pause, revoke, incidents) | Runs locally; used live on testnet |
| Demo on the existing setup | Passed end to end on 5 Dec (99 s and 118 s) |
| Quickstart from a clean clone | Passed on 8 Dec: five new accounts, a new agent and its two-key wallet, about 4 minutes on the rerun. The first attempt stopped on a transient node error and resumed. On 5 Dec the faucet returned `502` for two accounts, so it depends on the faucet. Not run from a GitHub clone on a second machine |
| Playground | Live on Railway; all four scenes passed on the live URL; button clicks in a browser not tested by us |
| Public site | Live on Vercel: overview and evidence pages |
| npm packages | Published 0.1.0; not used outside this repo yet |
| Contract that enforces the mandate on chain | **Not built** |
| Mainnet | **Not attempted** |

## Limitations

- **The mandate is stored on chain but enforced by the gate and the guard**, not by a contract. The chain itself enforces only the wallet's two-key rule.
- **A thief with the agent's wallet key** can still make the guard pay listed sellers, up to the daily cap.
- **The guard must run apart from the agent.** The demo keeps every key on one machine, which shows behaviour, not separation. If the guard is down, the agent cannot pay.
- **Impersonation proofs** cover ed25519 keys only, must be filed within 10 minutes, and are impossible once the agent is revoked.
- **Revoking** did not clear the registered agent wallet in our test, though the tool's description says it does. Check `is_active`.
- **A seller records its own refusals.** Anchoring stops it rewriting receipts, not leaving some out.
- **Facilitator:** we run our own; we found no public Concordium one to test against.
- **The console signs with the owner's wallet file**, so it listens only on the owner's machine. The playground has no owner wallet, so pause and revoke are not available there.
- **The playground is shared and limited:** one run at a time, 6 per visitor per hour, 150 a day. It uses a throwaway agent whose keys sit on the host; they control testnet accounts only. If its budget runs out, the buttons say so.

## Costs and next

Measured on testnet, 5 Dec 2026, in energy (NRG). A paid call is 735 NRG, paid by the sponsor. An anchor is about 1,000 to 1,125, an incident 1,000 to 1,150, an impersonation proof 3,000 to 3,100, a pause or resume 2,400 to 2,900, a revoke 2,800. Mainnet's energy price was not read, so we give no euro figure here; [docs/PRODUCTION.md](docs/PRODUCTION.md) has the estimate and its assumptions.

**Who pays us:** nothing is built. **Traction:** none; every transaction here came from our own accounts.

Next:
1. A contract that holds the agent's budget and enforces the mandate on chain.
2. Guard and sponsor on separate infrastructure, keys out of files, owner signing in their own wallet.
3. One network setting for mainnet, then a small pilot.
4. Direct payments and other services under the same limit.

## Layout

| Path | What it is |
|---|---|
| [`packages/gate`](packages/gate) | Seller middleware: handshake, checks, mandate, x402, receipts, incidents |
| [`packages/client`](packages/client) | Buyer `fetch` wrapper and the two-key payer |
| [`packages/guard`](packages/guard) | The service holding the wallet's second key |
| [`contracts/ledger`](contracts/ledger) | Rust smart contract; `mock-registry` and `ledger-tests` test it |
| [`apps/console`](apps/console) | Owner and seller console (Next.js, local only) |
| [`demo`](demo) | scout, datadesk, mallory, thief, setup, the demo runner and the playground server (`playground.ts`) |
| `Dockerfile`, `railway.json` | How the playground is built and run on Railway; keys come from an environment variable |
| [`site`](site) | The public site (static pages) |
| [`docs`](docs) | Testnet records, registry and x402 findings, reference, production plan |

## Disclosure

- **Built during the hackathon window:** first commit 4 Dec 2026 (`729840d`); no earlier code.
- **Reused code:** none of ours. Libraries: `@concordium/web-sdk`, `@x402/concordium`, `@x402/core`, Express, Next.js, better-sqlite3.
- **AI:** the code, tests and docs were written with Claude Code (Anthropic), directed and reviewed by the team lead.
- **Influence:** we studied [Remit](https://github.com/captainbishop/remit), an on-chain spending mandate for Arc, for ideas on limits and contract design. We copied no code.
- **Hosting:** the site runs on Vercel and the playground on Railway.
- **Fonts:** Geist and Geist Mono (SIL Open Font License).

## License

MIT. See [LICENSE](LICENSE).
