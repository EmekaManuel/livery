/** What an owner can do about their agents: look, limit, pause, revoke and answer incidents. */
import { toContractCall, type BuiltCall, type ContractCall } from "./chain.ts";
import type { Action, LedgerIncident } from "./ledger.ts";
import { encodeMandate, MANDATE_KEY, readMandate, type Mandate } from "./mandate.ts";
import type { Registry } from "./mcp.ts";
import { TESTNET_CONTRACTS } from "./verify.ts";

export interface OwnerAgent {
  tokenId: number;
  badge: string;
  status: string;
  /** The account the agent is registered to pay from. Revoking clears it. */
  wallet: string | null;
  mandate: Mandate | null;
}

export interface OwnerChain {
  /** Signs a contract call as the owner, submits it and returns its hash once final. */
  send: (call: ContractCall) => Promise<string>;
  /** Records a note on chain under the owner's signature. */
  record: (data: Uint8Array) => Promise<string>;
  ledger?: {
    incidents: () => Promise<LedgerIncident[]>;
    resolveCall: (id: number, action: Action) => Promise<ContractCall>;
    index: bigint;
  };
}

export interface OwnerDeskOptions {
  /** The owner's account address. */
  owner: string;
  registry: Registry;
  chain: OwnerChain;
}

export class OwnerRefused extends Error {}

const MAX_NOTE = 200;

/**
 * The registry service builds the payloads the owner signs, so each is checked first:
 * right contract, right entrypoint, and a token id that is the one asked for.
 */
function checked(built: BuiltCall, entrypoint: string, owner: string, tokenId: number): ContractCall {
  const token = Buffer.alloc(9);
  token.writeUInt8(8);
  token.writeBigUInt64LE(BigInt(tokenId), 1);
  const expected =
    built.contract_address.index === TESTNET_CONTRACTS.cis8004 &&
    built.contract_address.subindex === 0 &&
    built.receive_name === `CIS-8004.${entrypoint}` &&
    built.sender === owner &&
    built.parameter_hex.startsWith(token.toString("hex"));
  if (!expected) throw new OwnerRefused(`the registry returned a different call than ${entrypoint} for agent ${tokenId}; nothing was signed`);
  return toContractCall(built);
}

export function createOwnerDesk(options: OwnerDeskOptions) {
  const { owner, registry, chain } = options;

  async function agents(): Promise<OwnerAgent[]> {
    const listed = await registry.call<{ agents: { token_id: number }[] }>("agents_by_owner", { owner_account: owner, limit: 50 });
    const found = await Promise.all(
      listed.agents.map(async ({ token_id }) => {
        // The list comes from an indexer that can trail the chain, so each agent is read again.
        const [agent, mandate] = await Promise.all([
          registry.call<{ token_address: string; owner_account: string; status: string; agent_wallet: string | null } | null>("agent_of", { token_id: Number(token_id) }),
          readMandate(registry, Number(token_id)),
        ]);
        if (!agent || agent.owner_account !== owner) return null;
        return { tokenId: Number(token_id), badge: agent.token_address, status: agent.status, wallet: agent.agent_wallet, mandate };
      }),
    );
    return found.filter((agent) => agent !== null).sort((a, b) => b.tokenId - a.tokenId);
  }

  async function mine(tokenId: number) {
    const agent = await registry.call<{ owner_account: string } | null>("agent_of", { token_id: tokenId });
    if (agent?.owner_account !== owner) throw new OwnerRefused(`agent ${tokenId} is not yours`);
  }

  async function setMandate(tokenId: number, mandate: Mandate): Promise<string> {
    await mine(tokenId);
    const built = await registry.call<BuiltCall>("build_set_metadata", { token_id: tokenId, key: MANDATE_KEY, value_hex: encodeMandate(mandate), sender: owner });
    return chain.send(checked(built, "setMetadata", owner, tokenId));
  }

  async function setPaused(tokenId: number, paused: boolean): Promise<string> {
    const mandate = await readMandate(registry, tokenId);
    if (!mandate) throw new OwnerRefused("this agent has no readable mandate to pause; set one first");
    return setMandate(tokenId, { ...mandate, paused });
  }

  /** Permanent: the badge is retired, and its key and wallet are unlinked from it. */
  async function revoke(tokenId: number, reason: string): Promise<string> {
    await mine(tokenId);
    const built = await registry.call<BuiltCall>("build_revoke", { token_id: tokenId, reason: reason.trim().slice(0, MAX_NOTE) || undefined, sender: owner });
    return chain.send(checked(built, "revoke", owner, tokenId));
  }

  /** Incidents about this owner's agents, newest first. */
  async function incidents(known?: OwnerAgent[]): Promise<LedgerIncident[]> {
    if (!chain.ledger) return [];
    const ids = new Set((known ?? (await agents())).map((a) => a.tokenId));
    return (await chain.ledger.incidents()).filter((i) => ids.has(i.agent));
  }

  async function incident(id: number) {
    if (!chain.ledger) throw new OwnerRefused("no Ledger is configured");
    const found = (await chain.ledger.incidents()).find((i) => i.id === id);
    if (!found) throw new OwnerRefused(`there is no incident ${id}`);
    await mine(found.agent);
    return { found, ledger: chain.ledger };
  }

  async function resolve(id: number, action: Action): Promise<string> {
    const { found, ledger } = await incident(id);
    if (found.resolution) throw new OwnerRefused(`incident ${id} is already resolved`);
    return chain.send(await ledger.resolveCall(id, action));
  }

  /** A public answer to an incident, signed by the owner's account. */
  async function note(id: number, text: string): Promise<string> {
    const { ledger } = await incident(id);
    const words = text.trim();
    const message = Buffer.from(`livery-note|<${ledger.index},0>|incident ${id}|${words}`);
    if (!words || message.length > 253) throw new OwnerRefused("a note is 1 to about 200 characters");
    // A CBOR text string, so explorers show the words.
    const head = message.length < 24 ? [0x60 + message.length] : [0x78, message.length];
    return chain.record(Buffer.concat([Buffer.from(head), message]));
  }

  return { owner, agents, incidents, setMandate, setPaused, revoke, resolve, note };
}

export type OwnerDesk = ReturnType<typeof createOwnerDesk>;
