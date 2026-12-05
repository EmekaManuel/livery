import { AccountAddress, ContractAddress, Energy, Parameter, ReceiveName } from "@concordium/web-sdk";
import type { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { sendUpdate, type ContractCall } from "./chain.ts";
import type { Severity } from "./incidents.ts";
import type { Impersonation } from "./verify.ts";

/** Contract name of contracts/ledger. */
export const LEDGER = "livery_ledger";

/** Spare energy on top of what the dry run used. */
const MARGIN = 2_000n;

/** `anchorRoot(root, count)`: 32 bytes, then a little-endian u32. */
export function anchorRootParameter(root: string, count: number): Buffer {
  if (!/^[0-9a-f]{64}$/.test(root)) throw new Error("a root is 32 bytes of lowercase hex");
  const parameter = Buffer.alloc(36);
  parameter.write(root, 0, "hex");
  parameter.writeUInt32LE(count, 32);
  return parameter;
}

/** `proveImpersonation`: token id, the CIS-8 key, the signed message and the signature. */
export function proveImpersonationParameter(evidence: Impersonation): Buffer {
  const sized = (bytes: Buffer, width: 2 | 4) => {
    const length = Buffer.alloc(width);
    length.writeUIntLE(bytes.length, 0, width);
    return Buffer.concat([length, bytes]);
  };
  const agent = Buffer.alloc(8);
  agent.writeBigUInt64LE(BigInt(evidence.agent));
  const signature = Buffer.from(evidence.signature, "hex");
  if (signature.length !== 64) throw new Error("an ed25519 signature is 64 bytes");
  return Buffer.concat([
    agent,
    sized(Buffer.from(evidence.key.namespace), 4),
    sized(Buffer.from(evidence.key.key_type), 4),
    sized(Buffer.from(evidence.key.public_key_hex, "hex"), 4),
    sized(Buffer.from(evidence.message), 2),
    signature,
  ]);
}

/** Files impersonation proofs from one account, for `createProofReporter`. */
export function ledgerProver(node: ConcordiumGRPCNodeClient, from: Parameters<typeof sendUpdate>[1], index: bigint) {
  return async (evidence: Impersonation) =>
    sendUpdate(node, from, await ledgerCall(node, index, "proveImpersonation", proveImpersonationParameter(evidence), from.account));
}

/** `fileIncident`: token id, the evidence hash and the severity. */
export function fileIncidentParameter(agent: number, evidenceHash: string, severity: Severity): Buffer {
  if (!/^[0-9a-f]{64}$/.test(evidenceHash)) throw new Error("an evidence hash is 32 bytes of lowercase hex");
  const parameter = Buffer.alloc(41);
  parameter.writeBigUInt64LE(BigInt(agent));
  parameter.write(evidenceHash, 8, "hex");
  parameter.writeUInt8(severity, 40);
  return parameter;
}

/** The owner's possible answers, in the order the contract numbers them. */
export const ACTIONS = ["Dismissed", "Paused", "Revoked", "Remediated"] as const;
export type Action = (typeof ACTIONS)[number];

/** `resolveIncident`: incident id and the owner's action. */
export function resolveIncidentParameter(id: number, action: Action): Buffer {
  const parameter = Buffer.alloc(9);
  parameter.writeBigUInt64LE(BigInt(id));
  parameter.writeUInt8(ACTIONS.indexOf(action), 8);
  return parameter;
}

export interface LedgerIncident {
  id: number;
  agent: number;
  evidenceHash: string;
  severity: number;
  reporter: string;
  /** Unix time in seconds. */
  filedAt: number;
  resolution: Action | null;
  /** Set when the contract proved the offence itself: the account whose key signed it. */
  offender: string | null;
}

const account = (bytes: Buffer) => AccountAddress.toBase58(AccountAddress.fromBuffer(Uint8Array.from(bytes).buffer));

/** Reads what `getIncident` returns, or null if there is no such incident. */
export function parseIncident(id: number, hex: string): LedgerIncident | null {
  const bytes = Buffer.from(hex, "hex");
  if (bytes[0] !== 1) return null;
  const resolved = bytes[82] === 1;
  const offenderAt = resolved ? 84 : 83;
  return {
    id,
    agent: Number(bytes.readBigUInt64LE(1)),
    evidenceHash: bytes.subarray(9, 41).toString("hex"),
    severity: bytes.readUInt8(41),
    reporter: account(bytes.subarray(42, 74)),
    filedAt: Number(bytes.readBigUInt64LE(74) / 1000n),
    resolution: resolved ? (ACTIONS[bytes.readUInt8(83)] ?? null) : null,
    offender: bytes[offenderAt] === 1 ? account(bytes.subarray(offenderAt + 1, offenderAt + 33)) : null,
  };
}

async function view(node: ConcordiumGRPCNodeClient, index: bigint, entrypoint: string, parameter = "") {
  const result = await node.invokeContract({
    contract: ContractAddress.create(index, 0),
    method: ReceiveName.fromString(`${LEDGER}.${entrypoint}`),
    parameter: Parameter.fromHexString(parameter),
  });
  if (result.tag !== "success" || !result.returnValue) throw new Error(`the Ledger did not answer ${entrypoint}`);
  return Buffer.from(result.returnValue.buffer).toString("hex");
}

/** The newest incidents on the Ledger, newest first. */
export async function readIncidents(node: ConcordiumGRPCNodeClient, index: bigint, limit = 100): Promise<LedgerIncident[]> {
  const count = Number(Buffer.from(await view(node, index, "counts"), "hex").readBigUInt64LE(8));
  const ids = Array.from({ length: Math.min(count, limit) }, (_, i) => count - 1 - i);
  const found = await Promise.all(
    ids.map(async (id) => {
      const parameter = Buffer.alloc(8);
      parameter.writeBigUInt64LE(BigInt(id));
      return parseIncident(id, await view(node, index, "getIncident", parameter.toString("hex")));
    }),
  );
  return found.filter((incident) => incident !== null);
}

/** Files incidents from one account, for `createIncidentDesk`. */
export function ledgerIncidentSubmitter(node: ConcordiumGRPCNodeClient, from: Parameters<typeof sendUpdate>[1], index: bigint) {
  return async (agent: number, evidenceHash: string, severity: Severity) =>
    sendUpdate(node, from, await ledgerCall(node, index, "fileIncident", fileIncidentParameter(agent, evidenceHash, severity), from.account));
}

/** Reads a `RootAnchored` event as logged by the contract, or null for any other event. */
export function parseRootAnchored(event: string): { id: bigint; root: string; count: number } | null {
  const bytes = Buffer.from(event, "hex");
  // Tag 0, u64 id, 32-byte root, u32 count, 32-byte sender.
  if (bytes.length !== 77 || bytes[0] !== 0) return null;
  return { id: bytes.readBigUInt64LE(1), root: bytes.subarray(9, 41).toString("hex"), count: bytes.readUInt32LE(41) };
}

/** Prices a Ledger call by running it on the node first. Throws if the contract would reject it. */
export async function ledgerCall(
  node: ConcordiumGRPCNodeClient,
  index: bigint,
  entrypoint: string,
  parameter: Buffer,
  invoker: string,
): Promise<ContractCall> {
  const call = {
    address: ContractAddress.create(index, 0),
    receiveName: ReceiveName.fromString(`${LEDGER}.${entrypoint}`),
    parameter: Parameter.fromHexString(parameter.toString("hex")),
  };
  const preview = await node.invokeContract({
    invoker: AccountAddress.fromBase58(invoker),
    contract: call.address,
    method: call.receiveName,
    parameter: call.parameter,
    energy: Energy.create(30_000),
  });
  if (preview.tag !== "success") throw new Error(`the Ledger would reject ${entrypoint}`);
  return { ...call, energy: Energy.create(preview.usedEnergy.value + MARGIN) };
}

/** Anchors roots from one account, for `createAnchorer`. */
export function ledgerSubmitter(node: ConcordiumGRPCNodeClient, from: Parameters<typeof sendUpdate>[1], index: bigint) {
  return async (root: string, count: number) =>
    sendUpdate(node, from, await ledgerCall(node, index, "anchorRoot", anchorRootParameter(root, count), from.account));
}
