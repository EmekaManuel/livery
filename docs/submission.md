# Submission answers

## Submission details

**Livery: every agent answers to someone.**

APIs that sell to AI agents over x402 get paid, but cannot tell who is calling, whether that caller may spend this
money, or how to stop it. Livery is a gate that answers all three, using Concordium.

**How it answers the brief.** The brief asks for an agent on Ethereum or Solana that proves a verified human stands
behind it, pays on its own, and leaves a record. Our agents keep their own keys (scout: Solana, atlas: Ethereum), are
bound to a verified owner and registered with a badge; they pay over x402 within the owner's on-chain mandate; and
every verdict is anchored on our Ledger contract, with incidents naming offenders.

**What the agent does.** scout is a buyer agent. It buys a market brief from a paid API (datadesk) for 0.10 test CCD.
It also tries to overspend, gets impersonated, has its wallet key stolen, and is paused and revoked by its owner.
In `demo/scout-ai.ts` scout is an AI agent: Claude decides what to buy for its owner's task, and its only way to pay
is `liveryFetch`, so the badge check, the mandate and the guard apply to whatever the model decides. The model never
holds a key.
In a real testnet run the model asked for the 2.00 CCD report, the gate refused it (MANDATE_EXCEEDED, cap 0.50), and
the model bought the 0.10 brief instead and told its owner why:
https://ccdexplorer.io/testnet/transaction/d3dab04090806615adfb1594a117af474e4f72eaa3140df2d31f03a66e2eddc4

**Works with the agent you already run.** scout keeps the Solana key it already has; Livery binds it to a verified
owner instead of replacing it. A buyer swaps `fetch` for `liveryFetch` (Solana or Ethereum key); a seller adds one
middleware. A second agent, atlas, is registered on testnet with an Ethereum key: bound with ethereum-personal-sign, badge
JyP9V3CYvMfi2PPVQboge, card pinned, mandate set, its own wallet registered. It made a paid call signed with its Ethereum key, and its
2.00 CCD request was refused with MANDATE_EXCEEDED. It pays from a single-key wallet; only scout has the 2-of-3 leash.
https://ccdexplorer.io/testnet/transaction/1b6cffba26bf4db4633c32d78688dca045b1dde5d56e00decbcae4c723e60e9a

**How it works.**

1. The owner binds scout's key to their Concordium account (CIS-8), registers scout in the Agent Registry (ERC-8004, Concordium's CIS-8004)
   with an Agent Card, and writes a spending mandate on chain: per call, per day, allowed sellers and payees, expiry,
   paused.
2. On each request the gate demands a signature over the badge, audience, method, path and a one-time nonce. It checks
   the key backs the badge, the agent is active, the card matches its hash, the mandate allows the price, and the money
   comes from the agent's registered wallet. Only then does it take payment over x402.
3. **The leash:** scout's wallet needs two of three keys (agent, guard, owner). The guard co-signs only what the mandate
   allows, so a stolen agent key moves nothing by itself.
4. **The judge:** when someone presents another owner's badge, our Rust contract checks their signature against both
   registries on chain and records an incident naming their account. Nobody has to trust the seller's word.
5. **Receipts and recall:** every verdict becomes a receipt whose Merkle root is anchored on chain. The owner's console
   lists incidents, and pauses or revokes with sponsored transactions. The agent's next request fails.

**Accountability.** This is the record the brief asks for under EU AI Act Article 12: every paid call and refusal is a
receipt anchored on chain, incidents name the offending account, and the badge leads from the agent to a verified,
accountable owner. It supports record keeping; it is not a compliance claim, and a seller can still leave receipts out.

**Concordium components.** Agent Registry (ERC-8004 / CIS-8004) and CIS-8 key bindings; the Verified by Concordium badge; the
Agent Registry MCP server for lookups and unsigned transactions; x402 payments in native CCD with our own
fee-sponsoring facilitator; sponsored transactions for the owner's actions; 2-of-3 account keys; and our own smart
contract, the Livery Ledger, testnet instance `<13248,0>`.

**Seen on testnet**

- Paid call signed by agent and guard:
  https://ccdexplorer.io/testnet/transaction/e786437733ab2dd6f940895ff248324769f7f6ad1b1b0afe3770656dcecb0281
- Impersonation proven by the contract:
  https://ccdexplorer.io/testnet/transaction/e6e5469bcfd1f0360a8d1c14fca246a6b4262271876494f48da5255ac46332e9
- Ethereum-keyed agent atlas registered (CIS-8 binding, then CIS-8004):
  https://ccdexplorer.io/testnet/transaction/c830c42787e8843702c1725d51d2bc4183a4971652775102d584b8c249a9ba52
  https://ccdexplorer.io/testnet/transaction/e85580387cbf93ae21f05c5c443da11f98f897837aba9871f1eafb828ea70d72
- Owner revokes an agent, sponsored:
  https://ccdexplorer.io/testnet/transaction/a7d2e4eaf5c7f7bbcfe12e859be4d0911dc95171d4569b49a0cf0cb338f71451

**Run it.** Node 22 or later and pnpm 10:

```sh
pnpm install
pnpm quickstart    # creates testnet accounts (needs the testnet faucet) and registers the demo agent
pnpm demo          # guard, seller, console on http://127.0.0.1:4023, then the scenes
```

**Limits.** Testnet only. Impersonation proofs cover ed25519 keys and must be filed within 10 minutes. A thief with the
agent's wallet key can still make the guard pay listed sellers, up to the daily cap. The demo keeps all keys on one
machine.

## Link to code

https://github.com/EmekaManuel/livery

## Link to demo video

https://x.com/marrnueldev/status/2130396770211656142

## Testnet link

https://ccdexplorer.io/testnet/instance/13248/0

## Concordium components (tick these)

- Agent Registry & Verified by Concordium badge
- x402 payments
- Sponsored transactions
- Agent Registry MCP server
- Other: CIS-8 key binding, a Rust smart contract, 2-of-3 account keys

## Path to mainnet

**Who would use it.** Sellers of paid APIs who want agent revenue without anonymous callers: data, search, inference.
And whoever deploys the buying agents, who needs a spending limit that holds even if the agent is compromised, and a
way to recall it.

**How they adopt it.** A seller adds one Express middleware (`gate.paid({ price })`). A buyer wraps `fetch` with
`@manuelofthenorth/livery-client`. An owner registers the agent, sets its mandate and keeps one key of its wallet.

**What is left to build.**

In order, each step with what shows it is done:

1. **Separate the keys.** Guard and fee sponsor on their own infrastructure, keys in a secrets manager or HSM. Done
   when the agent's host holds only the agent key.
2. **Owners sign in their own wallet.** The console builds unsigned transactions for the Concordium Browser Wallet
   instead of holding a wallet file. Done when pause and revoke work with no key on our side.
3. **Shared state.** Our own registry access and one store for nonces and spend, so several gate instances enforce one
   daily cap. Done when two gates behind a load balancer refuse the same overspend.
4. **Mandate on chain.** A contract that holds the agent's budget and enforces the mandate, so the chain refuses an
   overspend even if the guard is compromised. Done when the stolen-key attacks fail with no guard running.
5. **Review.** A verifiable build and an independent review of the Ledger and the mandate contract.
6. **Mainnet.** One network setting; the code refuses anything but testnet today. Then a pilot: one seller of a paid
   API, one owner, a low daily cap, receipts published. Done when the pilot runs a month with every verdict anchored.

Funding for steps 4 to 6 is what we would ask of Concordium's Grants Program.

**Cost.** Measured on testnet, a paid call uses 735 NRG, about €0.015 at testnet's energy price, paid by the sponsor,
so sellers need a minimum price. Setting up an agent is about €0.29 once. Details and known limits are in
`docs/PRODUCTION.md`.

## Presentation and live demo

Leave both empty. The console signs with the owner's wallet, so it is built to run only on the owner's machine.

## Project image

`brand/livery-social-card.png` (1200 × 630).
