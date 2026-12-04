# Livery Ledger

The public record behind the gate: a Concordium V1 smart contract (Rust, concordium-std 11).

| Entrypoint | Who | Effect |
|---|---|---|
| `anchorRoot(root, count)` | any account | Stores the Merkle root of a batch of receipts; logs `RootAnchored` |
| `fileIncident(agent, evidence_hash, severity 1–3)` | any account | Opens an incident against a CIS-8004 token id; logs `IncidentFiled` |
| `proveImpersonation(agent, key, message, signature)` | any account | Checks the offence on chain and records an incident naming the signer; logs `ImpersonationProven` |
| `resolveIncident(id, action)` | the account holding that agent's token | `Dismissed`, `Paused`, `Revoked` or `Remediated`; logs `IncidentResolved` |
| `getAnchor(id)`, `getIncident(id)`, `counts()` | views | |

Ownership is asked of the agent registry (`balanceOf` on CIS-8004), whose address is fixed when the instance is
created. `resolveIncident` only records the owner's decision; pausing and revoking happen in the registry.

Anchors and incidents name their sender. Anyone can write one, so readers decide whose entries they trust. The
exception is an incident with an `offender`: the contract verified that one itself.

`proveImpersonation` accepts a `livery-handshake/v2` message that names the agent's badge, signed (ed25519) with a key
that CIS-8 binds to an account other than the agent's owner, and dated within 10 minutes of the block. Each signature
counts once.

## Build and deploy

```sh
cargo install --locked cargo-concordium --version 5.0.0
rustup target add wasm32v1-none
cargo concordium build --out dist/livery_ledger.wasm.v1          # in this folder
pnpm --filter @livery/demo deploy-ledger --submit                # prints the new LEDGER_INDEX
```

The instance is created with the two registry addresses: CIS-8004 `<12802,0>` and CIS-8 `<12801,0>`.

Testnet instance: `<13248,0>` ([records](../../docs/testnet.md)). It is not a verifiable build yet.

## Test

The tests run the built module against stand-in registries that replay real testnet answers.

```sh
cargo concordium build --out dist/livery_ledger.wasm.v1                    # in this folder
(cd ../mock-registry && cargo concordium build --out dist/livery_mock_registry.wasm.v1)
(cd ../ledger-tests && cargo test)                                          # uses Rust 1.93, see rust-toolchain.toml
```

## Receipt proofs

A leaf is `sha256(0x00 ‖ JSON array of the receipt fields)`, an inner node `sha256(0x01 ‖ left ‖ right)`, and an
unpaired node moves up unchanged. See `packages/gate/src/merkle.ts` and `receipts.ts`.
