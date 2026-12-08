// An in-memory stand-in for the registry tools the gate calls, mirroring behaviour seen on testnet.
import { encodeMandate, RegistryToolError, type ExternalKey, type Mandate, type Registry } from "@manuelofthenorth/livery-gate";

export interface FakeAgent {
  tokenId: number;
  badge: string;
  owner: string;
  key: ExternalKey | null;
  active: boolean;
  cardMatches: boolean | null;
  wallet?: string | null;
  mandate?: Mandate | null;
}

export function fakeRegistry() {
  const bindings = new Map<string, { owner: string; status: string }>();
  const agents: FakeAgent[] = [];

  const registry: Registry = {
    async call<T>(name: string, args: Record<string, unknown> = {}) {
      const byId = () => agents.find((a) => a.tokenId === args.token_id);
      const answer = (() => {
        switch (name) {
          case "owner_of_key":
            return bindings.get((args.external_key as ExternalKey).public_key_hex) ?? null;
          case "parse_token_address": {
            const agent = agents.find((a) => a.badge === args.token_address);
            if (!agent) throw new RegistryToolError("parse_token_address: bad checksum");
            return { contract_index: 12802, contract_subindex: 0, token_id_u64: agent.tokenId };
          }
          case "is_active":
            return { exists: !!byId(), active: byId()?.active ?? false };
          case "agent_by_external_reference": {
            const wanted = (args.external_reference as { key: ExternalKey }).key.public_key_hex;
            const agent = agents.find((a) => a.key?.public_key_hex === wanted);
            return agent ? { token_address: agent.badge, token_id_u64: agent.tokenId, owner_account: agent.owner } : null;
          }
          case "agent_of": {
            const agent = byId();
            return agent ? { owner_account: agent.owner } : null;
          }
          case "verify_agent_card":
            return { match: byId()?.cardMatches ?? null };
          case "get_agent_wallet":
            return { agent_wallet: byId()?.wallet ?? null };
          case "get_metadata": {
            const mandate = byId()?.mandate;
            return mandate ? { value_hex: encodeMandate(mandate) } : null;
          }
          default:
            throw new Error(`unexpected tool ${name}`);
        }
      })();
      return answer as T;
    },
  };

  return {
    registry,
    bind(key: ExternalKey, owner: string) {
      bindings.set(key.public_key_hex, { owner, status: "Active" });
    },
    addAgent(agent: FakeAgent) {
      agents.push(agent);
      return agent;
    },
    /** Revoking clears the external reference. On testnet the wallet stayed on the revoked token. */
    revoke(agent: FakeAgent) {
      agent.active = false;
      agent.key = null;
      agent.cardMatches = null;
    },
  };
}
