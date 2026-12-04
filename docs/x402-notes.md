# x402 settlement on Concordium testnet (BUILD.md UNKNOWN 1)

Researched 4 Dec 2026. Nothing here has been settled on-chain by us yet.

## What exists

- **[`@x402/concordium`](https://www.npmjs.com/package/@x402/concordium) 2.33.0**, from the
  [x402 repository](https://github.com/x402-foundation/x402/tree/main/typescript/packages/mechanisms/concordium),
  published by its Coinbase maintainers with npm provenance. Client, server and facilitator for the `exact` scheme.
- Networks: testnet `ccd:4221332d34e1694168c2a0c0b3fd0f27`, mainnet `ccd:9dd9ca4d19e9393877d2c44b70f89acb`.
- Settlement uses **V1 sponsored transactions**: the buyer signs as sender, the facilitator co-signs as sponsor,
  pays the fee, submits and waits for finality (about 10 s according to the package README).
- Assets: native `CCD` (6 decimals) or PLT tokens. Money prices such as `"$0.01"` resolve to the PLT `USDR`.
  Test CCD comes from the faucet; the README documents no public faucet for PLTs (they are issued on request).
- The facilitator's account must be neither sender nor recipient, and a payment expires within 10 minutes.

## Facilitators

| Option | Finding |
|---|---|
| `https://x402.org/facilitator` | `/supported` lists 11 kinds, **none on Concordium**. It does list Base Sepolia (`eip155:84532`), BUILD.md's fallback. |
| Concordium-hosted testnet facilitator | Not found in Concordium's pages, docs source or GitHub search. The community package `concordium-x402-seller` says one exists and needs a URL and API key from Concordium (unverified). The same README says it has reported "transaction not found" for finalized transfers. |
| Our own | `@x402/concordium/exact/facilitator` with a testnet sponsor account. No third party needed. |

Sources checked without finding facilitator details: concordium.com `/build/ai-agent-technology` and
`/build/developer`, agent-registry.concordium.com, and `Concordium/concordium-dapp-examples` (no x402 code;
`DevnetSponsoredTx` shows `addSponsor` / `Transaction.sponsor` for PLT transfers).
Concordium's [x402 integration page source](https://github.com/Concordium/concordium.github.io/blob/main/source/mainnet/how-to/integrations/x402-integration.rst)
describes an older flow (client broadcasts, sends `X-PAYMENT` with a transaction hash) that differs from the package.

## Related community packages

| Package | What it checks about an agent |
|---|---|
| `concordium-x402-seller` | Optionally, that a named agent is Active and the **paying account** is its on-chain `agentWallet` |
| `concordium-x402-guard` | The buyer's side: checks the seller's agent before paying |
| `concordium-agentgate` | Registered, Active, card hash; optionally payer = `agentWallet` or owner. Its README lists a signed badge challenge as not done |

So binding an agent to its *paying* account already exists in community code. What we have not seen elsewhere is a
signed challenge with the agent's CIS-8 key, owner-set spending limits, and recall. (Based on READMEs only.)
