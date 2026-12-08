# Submission answers

## Submission details

**Livery: every agent answers to someone.**

APIs that sell to AI agents over x402 get paid, but cannot tell who is calling, whether that caller may spend this
money, or how to stop it. Livery is a gate that answers all three, using Concordium.

**What the agent does.** scout is a buyer agent. It buys a market brief from a paid API (datadesk) for 0.10 test CCD.
It also tries to overspend, gets impersonated, has its wallet key stolen, and is paused and revoked by its owner.

**How it works.**

1. The owner binds scout's key to their Concordium account (CIS-8), registers scout in the Agent Registry (CIS-8004)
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

**Concordium components.** Agent Registry (CIS-8004) and CIS-8 key bindings; the Verified by Concordium badge; the
Agent Registry MCP server for lookups and unsigned transactions; x402 payments in native CCD with our own
fee-sponsoring facilitator; sponsored transactions for the owner's actions; 2-of-3 account keys; and our own smart
contract, the Livery Ledger, testnet instance `<13248,0>`.

**Seen on testnet**

- Paid call signed by agent and guard:
  https://ccdexplorer.io/testnet/transaction/e786437733ab2dd6f940895ff248324769f7f6ad1b1b0afe3770656dcecb0281
- Impersonation proven by the contract:
  https://ccdexplorer.io/testnet/transaction/e6e5469bcfd1f0360a8d1c14fca246a6b4262271876494f48da5255ac46332e9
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

1. One network setting for mainnet. The code refuses anything but testnet today.
2. The guard and fee sponsor on separate infrastructure, with keys in a secrets manager or HSM.
3. Owners signing in their own Concordium wallet; the console holds a wallet file today.
4. Our own registry access and shared state, so several gate instances enforce one daily cap.
5. A verifiable build and an independent review of the Ledger contract.
6. A pilot: one owner, one seller, a low daily cap.

**Cost.** Measured on testnet, a paid call uses 735 NRG, about €0.015 at testnet's energy price, paid by the sponsor,
so sellers need a minimum price. Setting up an agent is about €0.29 once. Details and known limits are in
`docs/PRODUCTION.md`.

## Presentation and live demo

Leave both empty. The console signs with the owner's wallet, so it is built to run only on the owner's machine.

## Project image

`brand/livery-social-card.png` (1200 × 630).
