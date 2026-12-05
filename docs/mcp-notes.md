# Agent Registry MCP: probe notes

Probed Fri 4 Dec 2026 against `https://agent-registry-mcp.concordium.com/mcp`.
Server `concordium-agent-registry-mcp` 0.1.0, protocol `2024-11-05`. 41 tools, one page. No auth, rate-limited per IP.
Re-run with `pnpm probe`. Raw output: [mcp-tools.json](mcp-tools.json), [mcp-probe.testnet.json](mcp-probe.testnet.json).

The service publishes **input schemas only** (no output schemas). Response shapes below were observed from live calls.

## Network selection

`?network=testnet` on `POST /mcp` is **ignored**. With the URL parameter and no argument, answers come from **mainnet**.
Only the tool argument `{"network":"testnet"}` selects testnet. Read tools default to `mainnet`; `build_*` tools that take `network` require it.
Token ids collide across networks: `agent_of {token_id:1735}` returns a different, real agent on mainnet, with no error.

## Testnet contracts (`contract_info`)

| | testnet | mainnet |
|---|---|---|
| CIS-8004 | `12802,0` | `10082,0` |
| CIS-8 | `12801,0` | `10081,0` |
| CIS-8004 admin | `3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8` | `3z9dkoTnLi2HEZvjnmKrMec2Gk2NKcEhdi4PugDWzP4GQtZiFa` |
| Explorer | https://testnet.ccdscan.io | https://ccdscan.io |

Module refs are identical on both: CIS-8004 `0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb`, CIS-8 `3236c12fade1b559935906df2e0e43a372234eac5d40599d6e6cb12cdd6b9afd`.

`network_status` (testnet): node `https://grpc.testnet.concordium.com:20000`, height about 51,664,500, indexer configured.

## Observed response shapes (testnet, agent token_id 1735)

| Call | Result |
|---|---|
| `owner_of_key {external_key}` | `{network, owner, external_key, proof_scheme, metadata[], status, last_updated}`; unknown key: `null` |
| `agent_by_external_reference` | `{network, token_address, token_id (string), token_id_u64, owner_account, agent_uri, metadata_hash_hex, external_reference, agent_wallet, status, registered_at}` |
| `agent_of` | same as above; missing: `null`; revoked: adds `revoked_at`, `revocation_reason` |
| `is_active` | `{exists, status, active}`; missing: `{exists:false, status:null, active:false}` |
| `verify_agent_card` | `{network, token_id, on_chain_uri, on_chain_hash_hex, fetched{http_status, byte_length, sha256_hex, body_preview}, match}`; a revoked agent with an unusable URI gave `match: null` and no `fetched` |
| `check_badge {id}` | `{..., on_chain{}, checks{}, badge_valid, issues[], network, expected{}}` |
| `get_metadata` | `null` when the key is unset (set value not yet observed) |
| `agents_by_owner` | `{network, count, total, agents[]}` |
| `build_set_metadata`, `build_revoke` | `{network, contract_address, receive_name, parameter_json, parameter_hex, suggested_energy: 30000, sender, notes[]}` (unsigned; nothing was submitted by the probe) |
| `build_cis8_canonical_bytes` | `{network, byte_length, bytes_hex, contract_address, genesis_hash, prefix_utf8, next_step}` |
| bad input | `result.isError: true` with a plain-text message |

Registry error codes seen in dry-runs: CIS-8004 `-7201` unauthorized, `-7204` external reference taken, `-7206` invalid external reference, `-7208` invalid metadata; CIS-8 `-7100` on a bad signature; `-2147483648` on an oversize metadata value.

Key encoding: `owner_of_key` accepts compressed or uncompressed secp256k1 but **returns compressed**, while the agent's `external_reference` stores what was registered (uncompressed here). Both inputs also worked in `agent_by_external_reference`. Do not compare key hex strings byte for byte.

Latency from this dev machine: about 0.65 to 0.75 s per call, new connection each time.

REST (`/openapi.json`): only `get-badge-json`, `check-badge` / `badge-check`, `verify-agent-card`, `build-set-agent-uri` (all keyed on the badge address), plus `/healthz`. There is no REST contract-info or network-status.

## Chain rules (dry-run on the testnet node)

`pnpm --filter @livery/demo check-rules` reproduces these with `invokeContract`: nothing is signed or submitted.

| Question | Result |
|---|---|
| Who can `setMetadata`? | Owner accepted, another account rejected `-7201`. Operator not tested. |
| What can a metadata value hold? | **Rejected `-7208` if it contains bytes 0-31, `"`, `&`, `'`, `<`, `>`, a backtick or DEL.** base64url is accepted. |
| Metadata size | 472 bytes accepted under `livery.mandate`, 473 rejected |
| Can I register an agent on someone else's key? | No, `-7206` |
| On a key with no CIS-8 binding? | No, `-7206` |
| Can one key back two agents? | No, `-7204` |
| `revoke` by a non-owner | `-7201` |
| CIS-8 `solana-ed25519` proof | A raw ed25519 signature over `bytes_hex` is accepted; a corrupted one is rejected `-7100` |
| `setAgentWallet` | The new wallet signs the 162-byte message with plain ed25519; the owner submits. Done on testnet |
| `get_agent_wallet` | Returns `{agent_wallet}` |
| `balanceOf` (CIS-2, on the node) | Token id is 8 bytes; returns 1 for the owning account, 0 for others. The Ledger relies on this |
| Sponsored transactions | Settled end to end on testnet as x402 CCD transfers. Not yet tried for contract calls such as revoke |

## Against BUILD.md

### The server disagrees

1. **The mandate cannot be stored as JSON** (flow 1 and 3): `"` is refused. **Decided (4 Dec):** the metadata value is base64url of the mandate JSON.
2. **`REVOKED` is unreachable in the listed check order** (flow 2, milestone 4). `build_revoke` is described as: "Marks the agent as Revoked, clears its external_reference, and resets agent_wallet to None." The lookup by key would then fail first. Check the presented badge's status before the reference lookup. **Observed on 5 Dec** (agent 1742): revoking cleared the external reference, but `get_agent_wallet` and `agent_of` still returned the wallet, despite the description. Check the agent is active; never infer it from the wallet.
3. **`?network=testnet` only applies to REST.** On `/mcp` it is ignored; every call needs the `network` argument. REST has no `contract-info` route.
4. **Registry reads take `token_id`, not the badge address** (`is_active`, `verify_agent_card`, `get_metadata`). Convert with `parse_token_address` or `agent_by_token_address`, and reject badges whose contract is not `12802,0`.
5. **Flow 1 omits `build_register`**, which mints the agent and sets `external_reference`. The card then needs the token id, public hosting, and its hash pinned with `build_set_agent_uri`.

### UNKNOWNs

| # | UNKNOWN | Status |
|---|---|---|
| 1 | x402 settlement on Concordium testnet | Researched: see [x402-notes.md](x402-notes.md). **Facilitator choice awaiting a decision.** |
| 2 | `setMetadata` access rules | Resolved for owner vs stranger: owner-gated. But see the value restriction above. |
| 3 | Sponsored transactions in the web SDK | The SDK and protocol support them. We would run the sponsor account; no registry MCP tool does it. The OpenAPI text mentions a "sponsor service" for `setAgentURI` but publishes no API for it. |
| 4 | Existing proof-of-possession | None found: no MCP tool checks a caller signature, and the badge docs describe no challenge step. |

### Design notes for the gate

- Revoking the agent does not revoke the CIS-8 binding (`build_cis8_revoke` is separate).
- Still require `owner_of_key.owner == agent.owner_account` and CIS-8 `status == "Active"`: what `transfer` does to `external_reference` is undocumented.
- `verify_agent_card` fetches an owner-controlled URL; treat anything other than `match === true` as failure.
- Sequential checks would add about 3 s per request; run reads in parallel. Any caching trades off against "revoked within one block".
- `agents_by_owner`, `list_agents`, history and feeds depend on the indexer; the chain reads do not.
- `agent_history` event payloads come back undecoded (`decoded: false`).

<!-- schemas: generated by scripts/probe-mcp.mjs -->

## All tool input schemas (41)

### agent_by_external_reference

Look up an agent by its on-chain external_reference. Uses the `Cis8` external-key shape (Ethereum, Solana, Cosmos, Fetch.ai). Returns the full agent record or null. Reads from chain — no indexer needed.

```json
{
  "type": "object",
  "properties": {
    "external_reference": {
      "type": "object",
      "description": "The ExternalReference to look up.",
      "properties": {
        "contract_address": {
          "type": "object",
          "properties": {
            "index": {
              "type": "integer",
              "minimum": 0
            },
            "subindex": {
              "type": "integer",
              "minimum": 0
            }
          },
          "required": [
            "index",
            "subindex"
          ]
        },
        "kind": {
          "type": "string",
          "enum": [
            "Cis8"
          ]
        },
        "key": {
          "type": "object",
          "description": "Required when kind=Cis8.",
          "properties": {
            "namespace": {
              "type": "string"
            },
            "key_type": {
              "type": "string"
            },
            "public_key_hex": {
              "type": "string",
              "pattern": "^[0-9a-fA-F]*$"
            }
          }
        },
        "id": {
          "type": "object",
          "description": "Unused; external references use the `key` shape.",
          "properties": {
            "namespace": {
              "type": "string"
            },
            "identifier_type": {
              "type": "string"
            },
            "identifier_hex": {
              "type": "string",
              "pattern": "^[0-9a-fA-F]*$"
            },
            "identifier_text": {
              "type": "string",
              "description": "Convenience: UTF-8 of identifier_hex. Either field accepted on input; identifier_hex wins if both supplied."
            }
          }
        }
      },
      "required": [
        "contract_address",
        "kind"
      ]
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "external_reference"
  ],
  "additionalProperties": false
}
```

### agent_by_token_address

Look up an agent by its canonical CIS-2 token address (Base58Check, e.g. `4PKN5QqU26BVreYq9ZYa`). Parses the address into (contract, token_id), then queries the chain. Same result shape as `agent_of`.

```json
{
  "type": "object",
  "properties": {
    "token_address": {
      "type": "string",
      "description": "Base58Check CIS-2 token address."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_address"
  ],
  "additionalProperties": false
}
```

### agent_history

Return every CIS-8004 + CIS-2 event for one token id, oldest first. Covers Registered, URIUpdated, ExternalReferenceSet, MetadataSet, Revoked, AgentWalletSet, Transfer (CIS-2). Requires the indexer.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2000,
      "default": 500
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_id"
  ],
  "additionalProperties": false
}
```

### agent_of

Look up an agent by token id on the CIS-8004 Agent Registry. Returns the full agent record (token_address, owner_account, agent_uri, metadata_hash, external_reference, agent_wallet, status, timestamps), or null if no agent exists for the given token id. Reads directly from the chain — no indexer required.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "description": "Token id as a decimal string or integer (u64).",
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_id"
  ],
  "additionalProperties": false
}
```

### agent_registry_capabilities

Introspect the server: list the tools currently available on this binary, surface tools that aren't available with a reason (e.g. `list_agents` requires an indexer URL), and report which backends are wired in for the queried network. Use this before calling enumeration tools to see whether they'll work.

```json
{
  "type": "object",
  "properties": {
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "additionalProperties": false
}
```

### agents_by_owner

Return every CIS-8004 agent currently owned by the given Base58 AccountAddress. Requires the sibling Agent Registry indexer.

```json
{
  "type": "object",
  "properties": {
    "owner_account": {
      "type": "string",
      "description": "Base58 AccountAddress."
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 1000,
      "default": 500
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "owner_account"
  ],
  "additionalProperties": false
}
```

### build_agent_badge

Add or upgrade the Concordium Badge on an EXISTING Agent Card without disturbing its other fields. Give it the card — either `card_json` (the served bytes as a string) or `card_url` (the service fetches it) — plus the owner account (and token_id once minted); it strips any legacy top-level `concordium` block, injects the current A2A extension badge into capabilities.extensions, refreshes the ERC-8004 registrations entry, and carries forward externalReference/services/agentWallet from a prior badge (contract refs re-encoded to CAIP-10). Returns the merged canonical JSON + its sha256. Host the returned JSON verbatim, then pin the new hash with build_set_agent_uri. Use build_agent_card for a brand-new card, or get_badge_json when you only want the badge block to paste yourself.

```json
{
  "type": "object",
  "properties": {
    "card_json": {
      "type": [
        "string",
        "null"
      ],
      "description": "The Agent Card JSON the agent currently serves (the bytes at agent_uri), as a string. Either this or card_url."
    },
    "card_url": {
      "type": [
        "string",
        "null"
      ],
      "format": "uri",
      "description": "Alternative to card_json: the URL the card is served at (usually the agent_uri). The service fetches it (HTTP 200 required) and uses the served bytes."
    },
    "owner_account": {
      "type": "string",
      "description": "Base58 Concordium account that owns the agent NFT."
    },
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        },
        {
          "type": "null"
        }
      ],
      "description": "On-chain token_id (decimal). When set, the badge carries the canonical tokenAddress + a registrations entry. Leave null pre-mint."
    },
    "agent_wallet": {
      "type": [
        "string",
        "null"
      ],
      "description": "Optional payment wallet override. Defaults to the prior badge's agentWallet, else owner_account."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "owner_account"
  ],
  "additionalProperties": false
}
```

### build_agent_card

Compose a complete A2A AgentCard JSON with a Concordium extension block, given human-shaped identity input. The tool injects every on-chain identifier (CAIP-2 chain id, token_address, contract refs) that a human can't reliably hand-write, and returns the canonical JSON plus its sha256. Use this from a conversation: collect name, description, skills, owner_account, optional token_id from the user, call this tool, then hand the resulting JSON to the user to host at `agent_uri` and the resulting hash to `build_set_agent_uri` to pin on-chain.

```json
{
  "type": "object",
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 128
    },
    "description": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2048
    },
    "agent_uri": {
      "type": "string",
      "format": "uri",
      "description": "Public URL where the card JSON will be hosted. Echoed into `url` and used as the hashing identity."
    },
    "owner_account": {
      "type": "string",
      "description": "Base58 Concordium account that owns / will own the agent NFT."
    },
    "agent_wallet": {
      "type": [
        "string",
        "null"
      ],
      "description": "Optional separate wallet for routing payments. Defaults to owner_account."
    },
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        },
        {
          "type": "null"
        }
      ],
      "description": "If known, the on-chain token_id (decimal). When set, the tool computes the canonical token_address. Leave null pre-mint."
    },
    "version": {
      "type": "string",
      "default": "1.0.0"
    },
    "skills": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "name": {
            "type": "string",
            "minLength": 1
          },
          "description": {
            "type": "string"
          },
          "tags": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "default": []
          }
        },
        "required": [
          "id",
          "name",
          "description"
        ],
        "additionalProperties": false
      }
    },
    "provider": {
      "type": [
        "object",
        "null"
      ],
      "properties": {
        "organization": {
          "type": "string"
        },
        "url": {
          "type": "string",
          "format": "uri"
        }
      },
      "required": [
        "organization"
      ],
      "additionalProperties": false
    },
    "documentation_url": {
      "type": [
        "string",
        "null"
      ],
      "format": "uri"
    },
    "external_reference": {
      "type": [
        "object",
        "null"
      ],
      "description": "Optional external-key binding. Shape: { kind: 'Cis8', namespace, identifier } where identifier is the human-readable handle.",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "Cis8"
          ]
        },
        "namespace": {
          "type": "string",
          "minLength": 1
        },
        "identifier": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "kind",
        "namespace",
        "identifier"
      ],
      "additionalProperties": false
    },
    "services": {
      "type": [
        "object",
        "null"
      ],
      "description": "Free-form key/value map of service endpoints surfaced under concordium.services (e.g. { tippingMcp: 'https://...' }).",
      "additionalProperties": {
        "type": "string"
      }
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "name",
    "description",
    "agent_uri",
    "owner_account"
  ],
  "additionalProperties": false
}
```

### build_cis8_canonical_bytes

Return the exact canonical bytes the external key MUST sign for `build_cis8_register`. The bytes are scheme-agnostic — the caller's signer wraps them per the proof scheme (e.g. ethereum-personal-sign prepends `\x19Ethereum Signed Message:\n<len>` before keccak256). Pure off-chain — no RPC.

```json
{
  "type": "object",
  "properties": {
    "concordium_account": {
      "type": "string",
      "description": "Base58 — the account claiming control."
    },
    "external_namespace": {
      "type": "string",
      "description": "CAIP-style chain id, e.g. \"eip155:1\"."
    },
    "external_key_namespace": {
      "type": "string",
      "description": "Usually matches external_namespace."
    },
    "external_key_type": {
      "type": "string",
      "description": "e.g. \"secp256k1-uncompressed\", \"ed25519\"."
    },
    "external_public_key_hex": {
      "type": "string",
      "pattern": "^[0-9a-fA-F]+$"
    },
    "proof_scheme": {
      "type": "string",
      "description": "ethereum-personal-sign | solana-ed25519 | cosmos-secp256k1 | fetch-ai-ed25519"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "concordium_account",
    "external_namespace",
    "external_key_namespace",
    "external_key_type",
    "external_public_key_hex",
    "proof_scheme"
  ],
  "additionalProperties": false
}
```

### build_cis8_register

Build a sign-ready CIS-8 `registerExternalKey` payload. Records the binding between the signer's Concordium account and the named external key. Requires a cryptographic proof — use `build_cis8_canonical_bytes` to get the exact bytes for the external key to sign before calling this.

```json
{
  "type": "object",
  "properties": {
    "external_key": {
      "type": "object",
      "properties": {
        "namespace": {
          "type": "string",
          "minLength": 1
        },
        "key_type": {
          "type": "string",
          "minLength": 1
        },
        "public_key_hex": {
          "type": "string",
          "pattern": "^[0-9a-fA-F]*$"
        }
      },
      "required": [
        "namespace",
        "key_type",
        "public_key_hex"
      ]
    },
    "proof": {
      "type": "object",
      "properties": {
        "scheme": {
          "type": "string",
          "minLength": 1
        },
        "signature_hex": {
          "type": "string",
          "pattern": "^[0-9a-fA-F]+$"
        }
      },
      "required": [
        "scheme",
        "signature_hex"
      ]
    },
    "metadata": {
      "type": [
        "array",
        "null"
      ],
      "items": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "minLength": 1,
            "maxLength": 64
          },
          "value": {
            "type": "string",
            "maxLength": 512
          }
        },
        "required": [
          "key",
          "value"
        ]
      }
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "external_key",
    "proof",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_cis8_revoke

Build a sign-ready CIS-8 `revoke` payload. Owner-only: caller must be the current active owner of the registration. Sets status to Revoked; the entry stays on chain for audit but isn't returned by owner_of_key as active.

```json
{
  "type": "object",
  "properties": {
    "identifier": {
      "type": "object",
      "properties": {
        "namespace": {
          "type": "string",
          "minLength": 1
        },
        "key_type": {
          "type": "string",
          "minLength": 1
        },
        "public_key_hex": {
          "type": "string",
          "pattern": "^[0-9a-fA-F]*$"
        }
      },
      "required": [
        "namespace",
        "key_type",
        "public_key_hex"
      ]
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "identifier",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_cis8_update_metadata

Build a sign-ready CIS-8 `updateMetadata` payload. Replaces metadata on an existing active CIS-8 registration. Caller must be the current owner of the registration or the contract rejects.

```json
{
  "type": "object",
  "properties": {
    "identifier": {
      "type": "object",
      "description": "The ExternalKeyId of the registration to update.",
      "properties": {
        "namespace": {
          "type": "string",
          "minLength": 1
        },
        "key_type": {
          "type": "string",
          "minLength": 1
        },
        "public_key_hex": {
          "type": "string",
          "pattern": "^[0-9a-fA-F]*$"
        }
      },
      "required": [
        "namespace",
        "key_type",
        "public_key_hex"
      ]
    },
    "metadata": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "minLength": 1,
            "maxLength": 64
          },
          "value": {
            "type": "string",
            "maxLength": 512
          }
        },
        "required": [
          "key",
          "value"
        ]
      }
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "identifier",
    "metadata",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_register

Build a sign-ready CIS-8004 `register` payload, which mints a new agent NFT to the signer. All fields except `sender` are optional. Pass `agent_uri` + `metadata_hash_hex` upfront if you've already materialised the agent card. The Cis10 external_reference variant currently rejects on the live DevNet/TestNet deployments — see the tool's source for details.

```json
{
  "type": "object",
  "properties": {
    "agent_uri": {
      "type": [
        "string",
        "null"
      ]
    },
    "metadata_hash_hex": {
      "type": [
        "string",
        "null"
      ],
      "pattern": "^[0-9a-fA-F]{64}$"
    },
    "external_reference": {
      "type": [
        "object",
        "null"
      ],
      "description": "Optional ExternalReference — see agent_by_external_reference for shape."
    },
    "initial_metadata": {
      "type": [
        "array",
        "null"
      ],
      "items": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string",
            "minLength": 1,
            "maxLength": 64
          },
          "value_hex": {
            "type": "string",
            "pattern": "^[0-9a-fA-F]*$"
          }
        },
        "required": [
          "key",
          "value_hex"
        ]
      }
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_revoke

Build a sign-ready CIS-8004 `revoke` payload. Marks the agent as Revoked, clears its external_reference, and resets agent_wallet to None. NFT is NOT burned — the token still exists, just status=Revoked.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "reason": {
      "type": [
        "string",
        "null"
      ],
      "maxLength": 256
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "token_id",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_set_agent_uri

Build a sign-ready `setAgentURI` payload. Returns both wire-hex and schema-typed JSON of the parameter. The caller's wallet signs + submits; this MCP holds no keys. Pass `agent_uri: null` (omit) to leave the URI unchanged, same for `metadata_hash_hex`. This is how a new card hash gets pinned after adding a badge (see get_badge_json). REST twin (keyed on the badge): GET /v1/build-set-agent-uri/{token_address}?metadata_hash_hex=&agent_uri=&sender=.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "agent_uri": {
      "type": [
        "string",
        "null"
      ]
    },
    "metadata_hash_hex": {
      "type": [
        "string",
        "null"
      ],
      "pattern": "^[0-9a-fA-F]{64}$",
      "description": "SHA-256 (64 hex chars) of the card bytes served at agent_uri."
    },
    "sender": {
      "type": "string",
      "description": "Account that will sign + submit."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "token_id"
  ],
  "additionalProperties": false
}
```

### build_set_agent_wallet

Build a sign-ready `setAgentWallet` payload. Requires the new wallet's ed25519 signature over the 162-byte canonical message — get those bytes via `set_agent_wallet_canonical_bytes` (it reads the current owner and wallet nonce from chain), sign them with the new wallet's account key, then pass the signature here. `signature_hex` is either the raw 64-byte signature (wrapped for you as AccountSignatures {credential 0: {key 0: Ed25519}}, wire 01 00 01 00 00 || sig) or an already-serialised AccountSignatures map for multi-key accounts. Two authorisations: the owner signs the TX, the new wallet's controller signs the message. The contract rejects with InvalidAgentWalletProof (-7212) if the signature is over anything but the live 162-byte message.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "new_wallet": {
      "type": "string",
      "description": "Base58 AccountAddress to route payments to."
    },
    "deadline_unix_ms": {
      "type": "integer",
      "minimum": 0,
      "description": "Unix ms; contract rejects after this. Must equal the deadline the canonical bytes were built with."
    },
    "signature_hex": {
      "type": "string",
      "pattern": "^[0-9a-fA-F]+$",
      "description": "Raw 64-byte ed25519 signature by the new_wallet account key over the canonical bytes (wrapped as AccountSignatures for you), or a serialised AccountSignatures map."
    },
    "sender": {
      "type": "string",
      "description": "The current token owner's account; signs and submits the TX."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "token_id",
    "new_wallet",
    "deadline_unix_ms",
    "signature_hex",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_set_external_reference

Build a sign-ready `setExternalReference` payload. Pass `external_reference: null` to clear; pass a `{contract_address, kind, key|id}` object to set. Same Cis10-rejection caveat as `build_register`.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "external_reference": {
      "type": [
        "object",
        "null"
      ]
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "token_id",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_set_external_registries

Build a sign-ready CIS-8004 `setExternalRegistries` payload. ADMIN-ONLY. Updates BOTH the linked CIS-8 contract address and the linked CIS-10 contract address atomically. Use after a CIS-8 or CIS-10 redeploy to point the agent registry at the new instance(s). Both addresses are required — pass the current value for whichever side you don't want to change.

```json
{
  "type": "object",
  "properties": {
    "cis8_contract": {
      "type": "object",
      "description": "New CIS-8 (External Key Registry) contract address.",
      "properties": {
        "index": {
          "type": "integer",
          "minimum": 0
        },
        "subindex": {
          "type": "integer",
          "minimum": 0
        }
      },
      "required": [
        "index",
        "subindex"
      ],
      "additionalProperties": false
    },
    "cis10_contract": {
      "type": "object",
      "description": "New CIS-10 (External Identifier Registry) contract address.",
      "properties": {
        "index": {
          "type": "integer",
          "minimum": 0
        },
        "subindex": {
          "type": "integer",
          "minimum": 0
        }
      },
      "required": [
        "index",
        "subindex"
      ],
      "additionalProperties": false
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "cis8_contract",
    "cis10_contract",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_set_metadata

Build a sign-ready CIS-8004 `setMetadata` payload. Writes one on-chain metadata key/value for the agent. The reserved key `agentWallet` is rejected by the contract; use `build_set_agent_wallet` for that with cryptographic proof.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "key": {
      "type": "string",
      "minLength": 1,
      "maxLength": 64
    },
    "value_hex": {
      "type": "string",
      "pattern": "^[0-9a-fA-F]*$"
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "token_id",
    "key",
    "value_hex",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_transfer

Build a sign-ready CIS-2 `transfer` payload for an agent NFT. CIS-8004's transfer hook ALSO clears `external_reference` and resets `agent_wallet` to None — the new owner has to re-run `build_set_external_reference` and `build_set_agent_wallet` after.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "from": {
      "type": "string",
      "description": "Base58 AccountAddress."
    },
    "to": {
      "type": "string",
      "description": "Base58 AccountAddress."
    },
    "data_hex": {
      "type": [
        "string",
        "null"
      ],
      "pattern": "^[0-9a-fA-F]*$",
      "description": "Optional bytes passed through to a contract recipient; usually empty."
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "token_id",
    "from",
    "to",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_transfer_admin

Build a sign-ready CIS-8004 `transferAdmin` payload. ADMIN-ONLY. Pass `new_admin: null` to RENOUNCE the admin role — this is IRREVERSIBLE and permanently locks the contract against future upgrades. Use deliberately.

```json
{
  "type": "object",
  "properties": {
    "new_admin": {
      "type": [
        "string",
        "null"
      ],
      "description": "Base58 AccountAddress to hand admin to. null = renounce."
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_update_operator

Build a sign-ready CIS-2 `updateOperator` payload. Add or remove an operator for the agent NFT. Pass an array of `{op, operator}` entries; `op` is `"add"` or `"remove"`; `operator` is a Base58 account or a `"contract:<idx>,<sub>"` reference.

```json
{
  "type": "object",
  "properties": {
    "updates": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "properties": {
          "op": {
            "type": "string",
            "enum": [
              "add",
              "remove"
            ]
          },
          "operator": {
            "type": "string"
          }
        },
        "required": [
          "op",
          "operator"
        ]
      }
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "updates",
    "sender"
  ],
  "additionalProperties": false
}
```

### build_upgrade

Build a sign-ready CIS-8004 `upgrade` payload. ADMIN-ONLY — the contract rejects callers other than the current admin (CIS-8004 v1.1 §7.x). Swaps the contract's module reference to `new_module_ref` and, optionally, invokes a migration entrypoint on `self` after the swap.

```json
{
  "type": "object",
  "properties": {
    "new_module_ref": {
      "type": "string",
      "pattern": "^[0-9a-fA-F]{64}$",
      "description": "32-byte module reference hex."
    },
    "migrate": {
      "type": [
        "object",
        "null"
      ],
      "properties": {
        "entrypoint": {
          "type": "string",
          "minLength": 1
        },
        "parameter_hex": {
          "type": "string",
          "pattern": "^[0-9a-fA-F]*$"
        }
      },
      "required": [
        "entrypoint"
      ]
    },
    "sender": {
      "type": "string"
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "new_module_ref",
    "sender"
  ],
  "additionalProperties": false
}
```

### check_account_badges

Validate the Concordium Badge on every CIS-8004 agent owned by an account. Lists the account's agents (indexer-required), fetches each agent's card, and checks the card's `concordium` block is well-formed and matches the on-chain record: owner, Active status, contracts, chain (CAIP-2), token address, and the SHA-256 metadata hash. Returns a per-agent verdict plus a valid/invalid summary. Others can call this to check their own cards. Account-only alias of check_badge (which also takes a single badge token address). REST twin: GET /v1/check-badge/{account} (alias: /v1/badge-check/{account}).

```json
{
  "type": "object",
  "properties": {
    "owner_account": {
      "type": "string",
      "description": "Base58 AccountAddress to check."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "owner_account"
  ],
  "additionalProperties": false
}
```

### check_badge

Check a Concordium Badge. `id` is a badge token address (→ the verdict for that one badge: on-chain record, card fetch + SHA-256 match, badge well-formedness, extension-form conformance, verification block) or a Concordium account (→ every badge the account owns). The network is resolved from the badge; pass `network` only to override. Same engine as check_account_badges. REST twin: GET /v1/check-badge/{id} (alias: /v1/badge-check/{id}).

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string",
      "description": "Badge token address (base58) or Concordium account address (base58)."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "id"
  ],
  "additionalProperties": false
}
```

### contract_info

Snapshot of the CIS-8004 + CIS-8 deployments for a network: addresses, module references, admin accounts, and the standards each contract advertises via CIS-0. Useful for confirming you're talking to the expected instance before any other lookup.

```json
{
  "type": "object",
  "properties": {
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "additionalProperties": false
}
```

### get_agent_wallet

Return the agent's current payment-routing wallet address (CIS-8004 `getAgentWallet`). Returns null when unset — which is the post-transfer state until the new owner re-runs `setAgentWallet`.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_id"
  ],
  "additionalProperties": false
}
```

### get_agent_wallet_nonce

Return the agent's current wallet nonce (CIS-8004 `getAgentWalletNonce`), the `wallet_set_nonce` the setAgentWallet canonical message must carry. It increments after every successful setAgentWallet and after every transfer-induced wallet reset, so build the message against the live value. Returns null when no agent exists at token_id. The contract returns Option<u64> (wire: 00 = none, 01 + 8 LE bytes = value).

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_id"
  ],
  "additionalProperties": false
}
```

### get_badge_json

Here is the badge → here is the JSON. Given only a Concordium Badge (the base58 CIS-2 token address), resolve the agent on chain and return the exact A2A extension object to paste into the Agent Card's capabilities.extensions, plus the ERC-8004 registrations entry and next_steps (host → hash the served bytes → pin with build_set_agent_uri → confirm with check_badge). The network is resolved from the badge itself; pass `network` only to override. Refuses revoked agents. REST twin: GET /v1/get-badge-JSON/{token_address}.

```json
{
  "type": "object",
  "properties": {
    "token_address": {
      "type": "string",
      "description": "Base58Check CIS-2 token address — the badge string (e.g. Mf22tDVkPKjbJDCFK4W73)."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_address"
  ],
  "additionalProperties": false
}
```

### get_metadata

Read an on-chain metadata key for an agent. Returns the value as both hex and (when valid UTF-8) text. Null if the key isn't set. The reserved key `agentWallet` returns the current payment wallet — prefer `get_agent_wallet` for that lookup since it returns a clean address.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "key": {
      "type": "string",
      "minLength": 1,
      "maxLength": 64
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_id",
    "key"
  ],
  "additionalProperties": false
}
```

### is_active

Is the agent at `token_id` currently Active? Returns `{active: bool, status: "Active"|"Revoked"|null, exists: bool}`. Convenience for `agent_of` callers that only need the status flag.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_id"
  ],
  "additionalProperties": false
}
```

### list_agents

List every registered agent on the chosen network. Paginated. Filterable by status (Active / Revoked) and owner_account. Requires the sibling Agent Registry indexer to be reachable at MCP_INDEXER_URL (or the per-network override); returns an error otherwise.

```json
{
  "type": "object",
  "properties": {
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 500,
      "default": 100
    },
    "offset": {
      "type": "integer",
      "minimum": 0,
      "default": 0
    },
    "status": {
      "type": "string",
      "enum": [
        "Active",
        "Revoked"
      ]
    },
    "owner": {
      "type": "string",
      "description": "Base58 AccountAddress filter."
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "additionalProperties": false
}
```

### network_status

Health-check a Concordium network. Returns the gRPC endpoint, latest finalised block height + hash, and (when an indexer URL is configured) the indexer's sync state and lag in blocks.

```json
{
  "type": "object",
  "properties": {
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "additionalProperties": false
}
```

### owner_of_key

CIS-8 lookup: return the current `Registration` for an external cryptographic key, or null if no active binding exists. Supported key types include `secp256k1-uncompressed` (Ethereum / EVM L2), `secp256k1-compressed` (Cosmos / Fetch.ai accounts), and `ed25519` (Solana / Fetch.ai uagent).

```json
{
  "type": "object",
  "properties": {
    "external_key": {
      "type": "object",
      "properties": {
        "namespace": {
          "type": "string",
          "minLength": 1
        },
        "key_type": {
          "type": "string",
          "minLength": 1
        },
        "public_key_hex": {
          "type": "string",
          "pattern": "^[0-9a-fA-F]*$"
        }
      },
      "required": [
        "namespace",
        "key_type",
        "public_key_hex"
      ]
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "external_key"
  ],
  "additionalProperties": false
}
```

### parse_token_address

Parse a Base58Check Concordium CIS-2 token address into its component fields: contract index, subindex, raw token id bytes, and (when the token id is 8 bytes) the decoded u64 form CIS-8004 entrypoints expect. Pure off-chain encoding — no chain round-trip.

```json
{
  "type": "object",
  "properties": {
    "token_address": {
      "type": "string",
      "minLength": 1
    }
  },
  "required": [
    "token_address"
  ],
  "additionalProperties": false
}
```

### recent_registrations

Return the most recent CIS-8004 `Registered` events, newest first. Useful for surfacing fresh agents to discover. Requires the indexer.

```json
{
  "type": "object",
  "properties": {
    "since_block": {
      "type": "integer",
      "minimum": 0,
      "description": "Optional: only events at this block height or later."
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 500,
      "default": 100
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "additionalProperties": false
}
```

### recent_transfers

Return the most recent CIS-2 `Transfer` events on the CIS-8004 agent NFT contract, newest first. Useful for surfacing recent ownership changes. Requires the indexer.

```json
{
  "type": "object",
  "properties": {
    "since_block": {
      "type": "integer",
      "minimum": 0
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 500,
      "default": 100
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "additionalProperties": false
}
```

### search_agents

Substring-match against agent_uri + decimal token_id text. Returns matching agents (same shape as list_agents). Requires the indexer.

```json
{
  "type": "object",
  "properties": {
    "q": {
      "type": "string",
      "minLength": 1
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 200,
      "default": 50
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "q"
  ],
  "additionalProperties": false
}
```

### set_agent_wallet_canonical_bytes

Return the exact 162-byte canonical message the new_wallet's controller MUST sign for `build_set_agent_wallet`. Layout: "CIS-8004/v1/setAgentWallet" (26) + token_id u64 LE (8) + owner AccountAddress (32) + new_wallet AccountAddress (32) + wallet_set_nonce u64 LE (8) + deadline u64 LE (8) + contract_address (16) + genesis_hash (32). Reads the current owner and wallet nonce from chain, so the bytes are correct for the live state and single-use (the nonce increments on every successful setAgentWallet). Sign them with plain ed25519 (no signMessage prefix) using the new wallet's account key, then pass the signature to build_set_agent_wallet.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "new_wallet": {
      "type": "string",
      "description": "Base58 AccountAddress."
    },
    "deadline_unix_ms": {
      "type": "integer",
      "minimum": 0
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "network",
    "token_id",
    "new_wallet",
    "deadline_unix_ms"
  ],
  "additionalProperties": false
}
```

### token_address

Compute the canonical Concordium CIS-2 token address (Base58Check) for a given `(contract_index, contract_subindex, token_id)` triple. Pure off-chain encoding — no chain round-trip required.

```json
{
  "type": "object",
  "properties": {
    "contract_index": {
      "type": "integer",
      "minimum": 0
    },
    "contract_subindex": {
      "type": "integer",
      "minimum": 0,
      "default": 0
    },
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    }
  },
  "required": [
    "contract_index",
    "token_id"
  ],
  "additionalProperties": false
}
```

### verify_agent_card

Verify an agent's off-chain card against its on-chain SHA-256 anchor. Fetches `agent_uri` (when `fetch=true`, default), hashes the response body, and compares against the on-chain `metadata_hash`. Returns `match=true` when both are present and equal, `false` on mismatch, `null` when either side is missing (e.g. agent has no agent_uri yet, or fetch was skipped). REST twin (keyed on the badge, not token_id): GET /v1/verify-agent-card/{token_address}.

```json
{
  "type": "object",
  "properties": {
    "token_id": {
      "anyOf": [
        {
          "type": "string",
          "pattern": "^[0-9]+$"
        },
        {
          "type": "integer",
          "minimum": 0
        }
      ]
    },
    "fetch": {
      "type": "boolean",
      "description": "Fetch agent_uri and recompute the hash. Default true.",
      "default": true
    },
    "network": {
      "type": "string",
      "description": "Configured network id; defaults to the server default when omitted.",
      "enum": [
        "devnet",
        "testnet",
        "mainnet"
      ],
      "default": "mainnet"
    }
  },
  "required": [
    "token_id"
  ],
  "additionalProperties": false
}
```
