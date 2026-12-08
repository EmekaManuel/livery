# Path to mainnet

Livery runs on Concordium **testnet only** and refuses mainnet wallets and payloads. Nothing here has been tried on
mainnet. This is what it would take.

## Who runs what

| Party | Runs | Holds | If it is lost or stolen |
|---|---|---|---|
| Owner | Console, or their own Concordium wallet | Account that owns the agent; third key of the agent's wallet | A thief could raise limits and add payees. Protect it like a treasury key |
| Agent | The buyer code with `@manuelofthenorth/livery-client` | Its CIS-8 key; first key of its wallet | Cannot spend alone. Revoke, or replace the key with owner and guard |
| Guard | `@manuelofthenorth/livery-guard` | Second key of the agent's wallet | Cannot spend alone. Replace the key with owner and agent |
| Seller | The gate in its API | Receiving account; an account that anchors and files | Cannot touch any buyer's money |
| Sponsor | x402 facilitator | An account that pays fees | Loses its own fee balance |

In the demo all of these share one folder on one laptop. That shows the behaviour, not the separation.

## What changes in the code

| Setting | Today | Mainnet |
|---|---|---|
| Node | `grpc.testnet.concordium.com` (`gate/src/chain.ts`) | Your own node, or a mainnet endpoint |
| x402 network | `CONCORDIUM_TESTNET_CAIP2` (gate, facilitator, client) | `ccd:9dd9ca4d19e9393877d2c44b70f89acb` |
| CIS-8004 / CIS-8 | `<12802,0>` / `<12801,0>` | `<10082,0>` / `<10081,0>` ([source](mcp-notes.md); confirm with `contract_info`) |
| Registry lookups | `network: "testnet"` forced on every call | Forced to `mainnet`. Token ids collide across networks, so never leave it to a default |
| Payload and wallet checks | Refuse anything not testnet | Refuse anything not mainnet |
| Explorer links, console label | testnet | mainnet |

These should become one `network` option, chosen once at startup, with the testnet refusals kept for the testnet value.
Mixing the two must stay impossible.

## What changes in operation

- **Keys.** Move every key out of files: a hardware wallet or Concordium Wallet for the owner, a secrets manager or HSM
  for guard, sponsor and seller.
- **Owner actions.** The console signs with the owner's wallet file and so only listens on the owner's machine. The
  registry already returns unsigned payloads; the owner should sign them in their own wallet instead.
- **Guard.** Run it on separate infrastructure from the agent, behind TLS, with monitoring. While it is down the agent
  cannot pay. It accepts any request carrying the agent's signature, so add its own rate limit.
- **Seller's admin routes.** They answer only local connections. A deployment needs real authentication.
- **Registry access.** A paid request makes about ten lookups across the gate and the guard, and the hosted MCP service
  is rate-limited per IP with no key. Run the service yourself, or read the contracts from your own node. If lookups
  fail, the gate serves nothing (`503`).
- **State.** Daily totals, receipts, incidents and nonces live in one process (SQLite or memory). Several instances
  need a shared store, or the caps and replay checks are per instance.
- **Facilitator.** The demo runs one inside the seller. `FACILITATOR_URL` points the demo seller at a hosted one;
  we found no public Concordium facilitator to test against ([notes](x402-notes.md)). A leashed wallet's transfer
  carries two signatures, so confirm a hosted facilitator accepts that.

## The Ledger contract

- Build it verifiably (`cargo concordium build --verifiable`) and publish the source, so anyone can match the module.
- Get an independent review. It has tests against replayed registry answers, no audit.
- It cannot be upgraded. A fix means a new instance, and readers must be told which one to trust.
- Anchors and incidents name their sender and anyone may write one. Only entries with a verified `offender` speak for
  themselves.

## What it costs

Energy used by our testnet transactions. Concordium prices energy in euros; the euro column uses testnet's current
parameter of 1/50,000 EUR per NRG. Read mainnet's with `getBlockChainParameters` before pricing anything. The CCD
amount moves with the on-chain exchange rate.

| Transaction | Who pays | Energy (NRG) | About |
|---|---|---|---|
| Set up an agent (bind, register, card, mandate, wallet, two-key change) | Owner | 14,600 | €0.29 |
| Paid call, two-key wallet | Sponsor | 735 | €0.015 |
| Pause, resume or change a mandate | Sponsor | 2,400–2,900 | €0.05–0.06 |
| Revoke | Sponsor | 2,800 | €0.06 |
| Anchor a batch of receipts | Seller | 1,000–1,125 | €0.02 |
| File an incident | Seller | 1,000–1,150 | €0.02 |
| Prove an impersonation | Seller | 3,000–3,100 | €0.06 |
| Resolve an incident, or post a signed note | Sponsor | 700–1,800 | €0.01–0.04 |
| Deploy the Ledger (once) | Deployer | 64,000 | €1.28 |

Two consequences:

- A paid call worth less than its fee loses the sponsor money. Set a price floor.
- Anchoring every five minutes with constant traffic is up to 288 transactions, about €6.50, per seller per day.
  Anchor less often if that is too much; the receipts only wait longer to become tamper-evident.

## Known limits

- Impersonation proofs cover ed25519 keys only, must be filed within 10 minutes, and are impossible once the agent is
  revoked.
- A thief with the agent's wallet key can still have the guard pay listed payees, up to the daily cap. The thief gains
  nothing, but the money is spent.
- A seller's gate counts only what the agent spends with that seller. The total across sellers is the guard's.
- Revoking is permanent: the agent needs a new registration, badge and Agent Card.
- Revocation did not clear the registered agent wallet in our test, although the tool's description says it does. Check
  `is_active`; never infer it from the wallet.
- A seller is trusted to record its own refusals. Anchoring stops it rewriting receipts later, not omitting them.

## Order of work

| Step | Done when |
|---|---|
| 1. One `network` option; testnet behaviour unchanged | All tests pass; mixing networks fails at startup |
| 2. Guard and sponsor on separate hosts, keys out of files | The demo runs with no key shared between hosts |
| 3. Owner signs in their own wallet | The console holds no key |
| 4. Own registry access and shared state | Two gate instances enforce one daily cap |
| 5. Verifiable Ledger build and review | The deployed module matches the published source |
| 6. Mainnet pilot: one owner, one seller, a low daily cap | A paid call, a refusal, a pause and a revoke seen on ccdscan.io |
