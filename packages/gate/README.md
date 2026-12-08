# @manuelofthenorth/livery-gate

Express middleware for x402 APIs. It checks that a calling agent holds the key behind its Concordium badge, keeps it
inside its owner's on-chain mandate, and records every verdict.

```ts
const gate = createPaywall({ audience: "api.example.com", payTo, facilitator });
app.get("/v1/report", gate.paid({ price: "0.10" }), handler);
```

**Testnet only.** It runs against Concordium testnet and has not been audited. Needs Node 22 or later.
Setup, the demo and the limits are in the [repository](https://github.com/EmekaManuel/livery); see its `docs/PRODUCTION.md` before relying on it.
