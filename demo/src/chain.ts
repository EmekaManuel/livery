import { AccountAddress, ContractAddress, Energy, Parameter, ReceiveName, type AccountSigner } from "@concordium/web-sdk";
import type { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { NODE_HOST, sendUpdate, testnetNode } from "@livery/gate";

export { NODE_HOST, testnetNode };
export const EXPLORER = "https://testnet.ccdscan.io";

/** Unsigned contract call as returned by the registry's `build_*` tools. */
export interface BuiltCall {
  network: string;
  contract_address: { index: number; subindex: number };
  receive_name: string;
  parameter_hex: string;
  suggested_energy: number;
  sender: string;
}

export function toContractCall(built: BuiltCall) {
  if (built.network !== "testnet") throw new Error(`refusing a ${built.network} payload`);
  return {
    address: ContractAddress.create(built.contract_address.index, built.contract_address.subindex),
    receiveName: ReceiveName.fromString(built.receive_name),
    parameter: Parameter.fromHexString(built.parameter_hex),
    energy: Energy.create(built.suggested_energy),
  };
}

/** Runs a call on the node without signing or submitting it. */
export function simulate(node: ConcordiumGRPCNodeClient, built: BuiltCall, invoker = built.sender) {
  const call = toContractCall(built);
  return node.invokeContract({
    invoker: AccountAddress.fromBase58(invoker),
    contract: call.address,
    method: call.receiveName,
    parameter: call.parameter,
    energy: call.energy,
  });
}

/** Signs a built call with the owner's account, submits it and waits for finalization. */
export async function submit(node: ConcordiumGRPCNodeClient, signer: AccountSigner, built: BuiltCall) {
  const preview = await simulate(node, built);
  if (preview.tag !== "success") throw new Error(`${built.receive_name} would be rejected: ${describeReason(preview.reason)}`);

  return sendUpdate(node, { account: built.sender, signer }, toContractCall(built));
}

export function describeReason(reason: unknown): string {
  if (reason && typeof reason === "object") {
    if ("rejectReason" in reason) return `code ${String(reason.rejectReason)}`;
    if ("tag" in reason) return String(reason.tag);
  }
  return "unknown reason";
}

export const explorer = {
  transaction: (hash: string) => `${EXPLORER}/?dcount=1&dentity=transaction&dhash=${hash}`,
  account: (address: string) => `${EXPLORER}/?dcount=1&dentity=account&daddress=${address}`,
  contract: (index: number) => `${EXPLORER}/?dcount=1&dentity=contract&dcontractaddressindex=${index}&dcontractaddresssubindex=0`,
};
