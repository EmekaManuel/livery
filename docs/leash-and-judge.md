# The leash and the judge: testnet tests

Both ideas were tried on testnet on 4 Dec 2026, on a separate wallet and a separate Ledger instance.
Neither is wired into the gate or the client yet.

## The leash: a wallet one key cannot spend from

The account [`4Ugscv…SoKY`](https://ccdexplorer.io/testnet/account/4UgscvRncQXZuMXnZZs1UdoyuqLavs9GCaCobTvfETnAZmSoKY)
holds three keys (agent, guard, owner) with a threshold of two.

| Test | Result |
|---|---|
| Change the account to three keys, threshold two | [done](https://ccdexplorer.io/testnet/transaction/53bded7f8f6724b96daeb8114970b0f211b4d84e805ffa08e685b9b46986f942) |
| Transfer signed by the agent key alone | rejected by the node, `Verification failed` |
| Transfer signed by the guard key alone | rejected by the node, `Verification failed` |
| Agent and guard together | [accepted](https://ccdexplorer.io/testnet/transaction/5e81a449485629ae5f95e3230ce413c1288e022b90681c60f20d28b43156a5ce) |
| x402 sponsored payment signed by the agent only | facilitator: `invalid_sender_signature` |
| x402 sponsored payment, each party signing separately | [verified and settled](https://ccdexplorer.io/testnet/transaction/b5d03b297fdba53da0e93719f670509c13dc1b9d51a202eacc7a931eb54fbd4c) |
| Owner and guard replace the agent's key, without the agent | [done](https://ccdexplorer.io/testnet/transaction/0aec20bad76240e350520e84b894f29c2feb29b920088e461af1a61564ec631a) |
| Old agent key and guard afterwards | rejected by the node |
| New agent key and guard | [accepted](https://ccdexplorer.io/testnet/transaction/352fb82eb1fa0434c69e402a1479c9a2cefe2c341c518b798c50d59b1ab2ed24) |

Notes for the build: the x402 client scheme creates one-signature transactions, so the client must build its own with
`addMultiSig(2)` before `addSponsor`. Parties sign copies and merge with `mergeSignaturesInto`. Key changes are only
available through the SDK's older `sendAccountTransaction`.

## The judge: impersonation proven by the contract

Ledger test instance [`<13248,0>`](https://ccdexplorer.io/testnet/instance/13248/0). `proveImpersonation` takes a
handshake that names a badge, checks the ed25519 signature itself, asks CIS-8 whose key signed and CIS-8004 whose
agent it is, and records an incident naming the signer's account.

| Dry run | Result |
|---|---|
| scout signing for its own badge | `NotImpersonation` |
| mallory blamed for a signature someone else made | `BadSignature` |
| Message naming a different badge | `NotThisBadge` |
| Signature an hour old | `OutOfTime` |
| Key bound to no account | `KeyNotBound` |
| mallory claiming scout's badge | accepted, 2433 NRG, [recorded](https://ccdexplorer.io/testnet/transaction/02b6cbbc4eea09368b3c9559990bdb2a57dd3bb91a4e92103d31e9cbe7c1b36b) |
| The same proof again | `AlreadyProven` |

Incident 0 on that instance names mallory's account `2xHBMR…7mK3` as offender, and its evidence hash equals the
SHA-256 of the signed message.

Limits: ed25519 keys only so far; a proof must be filed within 10 minutes of signing; nothing can be proven about
an agent already revoked. The signed message must include the badge (`livery-handshake/v2`), which the gate and
client do not send yet.
