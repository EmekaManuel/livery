# Testnet records

Public identifiers for the demo. No secrets belong in this file.

| | |
|---|---|
| Owner account | [`4rZbwKCivsCYireYfhF5DyjU6HiuAmhfLH7Xtd53GeYiMXkymR`](https://ccdexplorer.io/testnet/account/4rZbwKCivsCYireYfhF5DyjU6HiuAmhfLH7Xtd53GeYiMXkymR) |
| scout key (Solana devnet) | `8z6wdZRXHQXSUVBKer6Cyrt6oAi7SWeRAGp8hvJxcTLG` |
| scout token_id / badge | `1742` / `JyP9XmttDjE6wuFaoSvNd` |
| CIS-8 binding tx | [`d3dc54a4…`](https://ccdexplorer.io/testnet/transaction/d3dc54a462a19f69887e0331d3349de7484642d3eb92d5760ef648073fd0f862) |
| CIS-8004 register tx | [`7326ad2a…`](https://ccdexplorer.io/testnet/transaction/7326ad2a560cbd70a84abd0573078d57bb36a6138b0252b0fe97ff57ea085532) |
| Agent Card | [public gist](https://gist.github.com/EmekaManuel/8780f75ea7872dc731e7ca5647f4e2f7) |
| Card hash pinned tx | [`3a3bc1d0…`](https://ccdexplorer.io/testnet/transaction/3a3bc1d0e20ebf52fcd570bb650a73c8903e156b3087b0f36c7915b24bd9e61d) |
| Mandate tx | [`e504c88a…`](https://ccdexplorer.io/testnet/transaction/e504c88a5dcea10c80b061e512df5d748a9122c5a4fd0dfaa7c7116e1f29e931) |

## mallory (the impostor)

A separate testnet account with its own bound key and no agent.

| | |
|---|---|
| Account | [`2xHBMRDBaB4smU2iRZGc5suztTYo2Go4n25q2VwMtJRPjb7mK3`](https://ccdexplorer.io/testnet/account/2xHBMRDBaB4smU2iRZGc5suztTYo2Go4n25q2VwMtJRPjb7mK3) |
| mallory key (Solana devnet) | `6fK6igYLBSGadpckRwQxaM2ZEVHBrqxrPPWyXY8ngFV7` |
| CIS-8 binding tx | [`8920885d…`](https://ccdexplorer.io/testnet/transaction/8920885d07d3fc8eddf358be053dbb8afbf454915115e1f041859a50411728de) |

Live on 4 Dec: scout `200`, mallory presenting scout's badge `403 BADGE_MISMATCH`.

## Payments, receipts and the Ledger

| | |
|---|---|
| scout's wallet (pays) | [`3QZJ9TAV53p5ZG9jVYnxwoXCBQC6ArEff2zvTSQDXUbRtxadK9`](https://ccdexplorer.io/testnet/account/3QZJ9TAV53p5ZG9jVYnxwoXCBQC6ArEff2zvTSQDXUbRtxadK9) |
| datadesk (is paid, anchors receipts) | [`4TfdTgBCV7C2EqnNLjdSrymYqGGJiFULupRNxbrLncE64T65Bx`](https://ccdexplorer.io/testnet/account/4TfdTgBCV7C2EqnNLjdSrymYqGGJiFULupRNxbrLncE64T65Bx) |
| facilitator (sponsors fees) | [`37KkaqvppzH3ZwJ39sh19zAfPFGUGUSqEPYm2XeTfaEMuP23zH`](https://ccdexplorer.io/testnet/account/37KkaqvppzH3ZwJ39sh19zAfPFGUGUSqEPYm2XeTfaEMuP23zH) |
| scout's wallet registered as agent wallet | [`2e26cb0e…`](https://ccdexplorer.io/testnet/transaction/2e26cb0e206c153f8a0aa973d796e0cfaf76deece88b18d150cb725dd062839e) |
| First paid call, 0.10 CCD | [`3b4d2529…`](https://ccdexplorer.io/testnet/transaction/3b4d2529868abcd444b5fc4dca800c7ca6e1d39079cea9cb3520ef142a380de6) |
| Ledger contract | [`<13247,0>`](https://ccdexplorer.io/testnet/instance/13247/0) |
| Ledger module reference | `087c057dc9528d37291bb027a71e902a7849b87033388fd2b6b212d26fb8d314` |
| Module deploy tx | [`8585ee29…`](https://ccdexplorer.io/testnet/transaction/8585ee292f97a40371714ec5c6841c5f32989ace55f9ac1ea12f4144ea5a579b) |
| Instance init tx | [`b5f98543…`](https://ccdexplorer.io/testnet/transaction/b5f985435be886fd415e0fa9063c65f1dd0f346a93f4317ba93e81f56d1c059e) |
| First anchored root (3 receipts) | [`d1f5087a…`](https://ccdexplorer.io/testnet/transaction/d1f5087a8027b40a324c1bad3533906590ae651b4dde540bb290593cb31bed1a) |

The three receipts under that root: the paid call (`ALLOW`), the 2 CCD report (`MANDATE_EXCEEDED`) and mallory
(`BADGE_MISMATCH`).
| Card re-pinned with scout's wallet | [`fdf34639…`](https://ccdexplorer.io/testnet/transaction/fdf34639eb505717ea1767627fd45f2ed0b35bc7ccffbf930650d1e69ec48b02) |
| Latest paid call | [`5e25928c…`](https://ccdexplorer.io/testnet/transaction/5e25928c1a92860afada35d73aed1d0eaecd6f2c397c1cfad00f4ada4663a548) |
| Latest anchored root (receipts 4–6) | [`4a53dc19…`](https://ccdexplorer.io/testnet/transaction/4a53dc1996541b87e13c6ff25594ab1df413aee035a707c65cf03e6de933943c) |

## Ledger permission check

One incident was filed to test the contract and then closed. It does not describe anything scout did.

| | |
|---|---|
| Test incident 0 filed by datadesk (severity 1) | [`9ae52f7e…`](https://ccdexplorer.io/testnet/transaction/9ae52f7eec8b0e855030fc8fa4a05cd4c5b3e77cfcb049d351531123249457e9) |
| Dismissed by scout's owner | [`2b63bc0a…`](https://ccdexplorer.io/testnet/transaction/2b63bc0a51fc45cf922379b71b60fda7dc0e10f8faafc933ff510f45a7c6d45d) |

Dry runs of `resolveIncident` before it was closed: the owner was accepted; mallory and datadesk were rejected
`-8` (`NotAgentOwner`). Severity 4 was rejected.
