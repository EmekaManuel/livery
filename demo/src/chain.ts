import { AccountAddress, type AccountSigner } from "@concordium/web-sdk";
import type { ConcordiumGRPCNodeClient } from "@concordium/web-sdk/nodejs";
import { NODE_HOST, sendUpdate, testnetNode, toContractCall, type BuiltCall } from "@manuelofthenorth/livery-gate";

export { NODE_HOST, testnetNode, toContractCall, type BuiltCall };
export const EXPLORER = "https://ccdexplorer.io/testnet";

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
  transaction: (hash: string) => `${EXPLORER}/transaction/${hash}`,
  account: (address: string) => `${EXPLORER}/account/${address}`,
  contract: (index: number) => `${EXPLORER}/instance/${index}/0`,
};
