# @manuelofthenorth/livery-client

The buyer's side of [Livery](https://github.com/EmekaManuel/livery): `fetch` that signs the gate's challenge and pays over x402 in test CCD.

```ts
const buy = liveryFetch({ badge, signer, audience: "api.example.com", pay });
const response = await buy("https://api.example.com/v1/report");
```

**Testnet only.** It runs against Concordium testnet and has not been audited. Needs Node 22 or later.
Setup, the demo and the limits are in the [repository](https://github.com/EmekaManuel/livery); see its `docs/PRODUCTION.md` before relying on it.
