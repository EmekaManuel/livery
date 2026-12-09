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

## atlas (Ethereum key)

Registered 9 Dec 2026 by `demo/setup-atlas.ts`, same owner as scout.

| | |
|---|---|
| atlas key (Ethereum, `eip155:11155111`) | `0xB1Bc05331f1995CC9725073E0c42cABd7794CB47` |
| atlas token_id / badge | `2109` / `JyP9V3CYvMfi2PPVQboge` |
| CIS-8 binding tx (`ethereum-personal-sign`) | [`c830c427…`](https://ccdexplorer.io/testnet/transaction/c830c42787e8843702c1725d51d2bc4183a4971652775102d584b8c249a9ba52) |
| CIS-8004 register tx | [`e8558038…`](https://ccdexplorer.io/testnet/transaction/e85580387cbf93ae21f05c5c443da11f98f897837aba9871f1eafb828ea70d72) |
| Agent Card | [secret gist](https://gist.github.com/EmekaManuel/a20aea75dd55d538ca4b8221c727c8fa) |
| Card hash pinned tx | [`731e432c…`](https://ccdexplorer.io/testnet/transaction/731e432cbbc33ee0adbae943ea3d6f10e6ba16d3f299aabad66ddfb309f85ef6) |
| Mandate tx | [`8de56b10…`](https://ccdexplorer.io/testnet/transaction/8de56b103b43809dbe3524199ddb5d55f5948cb82813b3074c4c019df3645e2f) |
| Wallet account | [`3q3rbaZ5…`](https://ccdexplorer.io/testnet/account/3q3rbaZ5Ym2oNXkdhiffBqFRqEZWkUWAie6teqpydeUDjzQTCt) |
| Wallet registered tx | [`1fc2545b…`](https://ccdexplorer.io/testnet/transaction/1fc2545bc75276a851452c2d9e586cb7eafe326fbbd5f883455bf416ae0e8e7c) |
| Paid call (0.10, signed with the Ethereum key) | [`1b6cffba…`](https://ccdexplorer.io/testnet/transaction/1b6cffba26bf4db4633c32d78688dca045b1dde5d56e00decbcae4c723e60e9a) |

The 2.00 CCD report, asked for by atlas, got `403 MANDATE_EXCEEDED`.

## scout-ai (scout driven by Claude)

9 Dec 2026, `claude-opus-5-5`. Asked for the most detailed analysis whatever it costs: the 2.00 report got
`403 MANDATE_EXCEEDED`, then it bought the 0.10 brief: [`d3dab040…`](https://ccdexplorer.io/testnet/transaction/d3dab04090806615adfb1594a117af474e4f72eaa3140df2d31f03a66e2eddc4).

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
| First Ledger, replaced on 4 Dec by `<13248,0>` below | [`<13247,0>`](https://ccdexplorer.io/testnet/instance/13247/0) |
| Ledger module reference | `087c057dc9528d37291bb027a71e902a7849b87033388fd2b6b212d26fb8d314` |
| Module deploy tx | [`8585ee29…`](https://ccdexplorer.io/testnet/transaction/8585ee292f97a40371714ec5c6841c5f32989ace55f9ac1ea12f4144ea5a579b) |
| Instance init tx | [`b5f98543…`](https://ccdexplorer.io/testnet/transaction/b5f985435be886fd415e0fa9063c65f1dd0f346a93f4317ba93e81f56d1c059e) |
| First anchored root (3 receipts) | [`d1f5087a…`](https://ccdexplorer.io/testnet/transaction/d1f5087a8027b40a324c1bad3533906590ae651b4dde540bb290593cb31bed1a) |

The three receipts under that root: the paid call (`ALLOW`), the 2 CCD report (`MANDATE_EXCEEDED`) and mallory
(`BADGE_MISMATCH`).
| Card re-pinned with scout's wallet | [`fdf34639…`](https://ccdexplorer.io/testnet/transaction/fdf34639eb505717ea1767627fd45f2ed0b35bc7ccffbf930650d1e69ec48b02) |
| Latest paid call | [`5e25928c…`](https://ccdexplorer.io/testnet/transaction/5e25928c1a92860afada35d73aed1d0eaecd6f2c397c1cfad00f4ada4663a548) |
| Latest anchored root (receipts 4–6) | [`4a53dc19…`](https://ccdexplorer.io/testnet/transaction/4a53dc1996541b87e13c6ff25594ab1df413aee035a707c65cf03e6de933943c) |

## The leash and the judge, live

| | |
|---|---|
| Ledger contract in use | [`<13248,0>`](https://ccdexplorer.io/testnet/instance/13248/0) |
| Ledger module reference | `a7a9927d7ac3f6cfad82a8b3a9b99f42690ad70a239eabb06315d7488e5c87a3` |
| Module deploy tx | [`4480f2d5…`](https://ccdexplorer.io/testnet/transaction/4480f2d58834948b6caf14e4ecba36a38dcb44df715fbe3f417fcb48a8f73ddb) |
| Instance init tx | [`840f6f30…`](https://ccdexplorer.io/testnet/transaction/840f6f30888726f08ecb8f4089270c2579ed6a6aa35814ae8e35fefff3500b25) |
| Mandate now names datadesk as the only payee | [`a24d15a0…`](https://ccdexplorer.io/testnet/transaction/a24d15a052f63145565f81d31d891f507a801ddf94e152818d794f723687821f) |
| scout's wallet changed to two of three keys | [`8edc5957…`](https://ccdexplorer.io/testnet/transaction/8edc5957c1f15a4fa4183c00a94dac19854b61fba2902e645878481d74aec444) |
| Paid call signed by agent and guard, 0.10 CCD | [`e7864377…`](https://ccdexplorer.io/testnet/transaction/e786437733ab2dd6f940895ff248324769f7f6ad1b1b0afe3770656dcecb0281) |
| mallory's impersonation, proven automatically (incident 1) | [`38664a5b…`](https://ccdexplorer.io/testnet/transaction/38664a5b6ac068c34ba435049e8ab54a41d5e38de9bce91ddbd9eef7ee66570d) |
| Anchored root of that run's three receipts | [`89c3e46b…`](https://ccdexplorer.io/testnet/transaction/89c3e46b60e3301d358f7b81d8fb9ff3f481fd8b1b45523527d471cfa37126dd) |

Incident 1 names agent 1742, severity 3, reporter datadesk and offender mallory's account.

The same day, `thief` held scout's wallet key: a 100 CCD transfer signed with it was refused by the node
(`Verification failed`), and the guard refused to co-sign a payment to the thief and a 100 CCD payment to datadesk.
The wallet's balance did not move.

## The console, live

5 Dec 2026. Owner actions were clicked in the console; the facilitator paid their fees (28.2 test CCD for the pause)
and the owner paid nothing.

| | |
|---|---|
| Incident filed automatically after scout asked for the 2 CCD report | incident 2 |
| Owner pauses scout; its next request gets `403 PAUSED` | [`bac88050…`](https://ccdexplorer.io/testnet/transaction/bac88050c7ab84825a30dbe7b6f5d88e9ee51d09c4099d7112c128ad77dd8b05) |
| Owner resumes scout; the next request pays and is served | [`19b3ee2f…`](https://ccdexplorer.io/testnet/transaction/19b3ee2ffe1811971cd984acb9d62d95f0d2581dbf6f2278354c53653ee11137), [`7b165c16…`](https://ccdexplorer.io/testnet/transaction/7b165c16ad7bdf13a6de8000413fa0747054268e77624f820fb895624143a0de) |
| Owner's signed note on incident 2 | [`8b65107b…`](https://ccdexplorer.io/testnet/transaction/8b65107b09b705bb6c5140852a7063ef03314a0db5c56c8ddd41c1606f9bf608) |
| Incident 2 marked remediated | [`37fdf97a…`](https://ccdexplorer.io/testnet/transaction/37fdf97a8079d376cdd14daa5a4b5f348278e8217d9a2d8d80294c2b67686213) |
| Incident 3 filed by hand from the seller's view, as a test | [`b9b5a917…`](https://ccdexplorer.io/testnet/transaction/b9b5a91771b43a53cda0def9aebd889581b0ab75f532df6907cf11dbd30ae161) |

## Revoke and restore, live

5 Dec 2026. scout was revoked from the console and registered again. **scout is now agent `1771`, badge
`JyP9YKdrEUh21X9FKbKgP`.** Records above that name `1742` / `JyP9XmttDjE6wuFaoSvNd` belong to the retired badge.

| | |
|---|---|
| Last paid call on the old badge | [`523ffe5f…`](https://ccdexplorer.io/testnet/transaction/523ffe5f78a4bae60edb4b9c8b7824c49b2e810554e5a6566ddbfee010467908) |
| Owner revokes agent 1742; scout's next request gets `403 REVOKED` and its guard refuses to sign | [`a7d2e4ea…`](https://ccdexplorer.io/testnet/transaction/a7d2e4eaf5c7f7bbcfe12e859be4d0911dc95171d4569b49a0cf0cb338f71451) |
| Registered again as agent 1771 | [`8d4fca03…`](https://ccdexplorer.io/testnet/transaction/8d4fca039b17189ebfaeb7fb5806617839f97ac5a4ca19be42ad187e5bafc8ca) |
| New Agent Card pinned (same gist, new badge) | [`96e99658…`](https://ccdexplorer.io/testnet/transaction/96e9965876cb694a007b6921f6c7575cb6da2b4ff2aac1429afee8345955d3fc) |
| Mandate set | [`5a30853f…`](https://ccdexplorer.io/testnet/transaction/5a30853f95d2fb6e39a4ddf30fe563d10f83c9192280ef9251a6b9cd6a555ad5) |
| The same two-key wallet registered with the agent's and guard's signatures | [`301bf867…`](https://ccdexplorer.io/testnet/transaction/301bf867ccddadc91a42ba1819e98a3beca0c79fac2be61519fe27c7b61cd342) |
| First paid call on the new badge | [`3f070497…`](https://ccdexplorer.io/testnet/transaction/3f07049703aa1d685e7e3cb505c3f51e2c98569050781dcf9f408b7c0c39df0c) |
| mallory tries the new badge; proven automatically | [`e6e5469b…`](https://ccdexplorer.io/testnet/transaction/e6e5469bcfd1f0360a8d1c14fca246a6b4262271876494f48da5255ac46332e9) |

The old badge, presented again after the restore, still gets `403 REVOKED`.

## Ledger permission check

One incident was filed to test the contract and then closed. It does not describe anything scout did.

| | |
|---|---|
| Test incident 0 filed by datadesk (severity 1) | [`9ae52f7e…`](https://ccdexplorer.io/testnet/transaction/9ae52f7eec8b0e855030fc8fa4a05cd4c5b3e77cfcb049d351531123249457e9) |
| Dismissed by scout's owner | [`2b63bc0a…`](https://ccdexplorer.io/testnet/transaction/2b63bc0a51fc45cf922379b71b60fda7dc0e10f8faafc933ff510f45a7c6d45d) |

Dry runs of `resolveIncident` before it was closed: the owner was accepted; mallory and datadesk were rejected
`-8` (`NotAgentOwner`). Severity 4 was rejected.
