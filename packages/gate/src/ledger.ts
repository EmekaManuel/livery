import { AccountAddress, ContractAddress, Energy, Parameter, ReceiveName } from "@concordium/web-sdk";
import type { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { sendUpdate, type ContractCall } from "./chain.ts";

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
