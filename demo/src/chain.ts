import {
  AccountAddress,
  CcdAmount,
  ContractAddress,
  Energy,
  isRejectTransaction,
  Parameter,
  ReceiveName,
  Transaction,
  type AccountSigner,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";

export const NODE_HOST = "grpc.testnet.concordium.com";
export const EXPLORER = "https://testnet.ccdscan.io";

export function testnetNode() {
  return new ConcordiumGRPCNodeClient(NODE_HOST, 20000, credentials.createSsl());
}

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

  const call = toContractCall(built);
  const sender = AccountAddress.fromBase58(built.sender);
  const { nonce } = await node.getNextAccountNonce(sender);
  const signable = Transaction.updateContract(
    { amount: CcdAmount.zero(), address: call.address, receiveName: call.receiveName, message: call.parameter },
    call.energy,
  )
    .addMetadata({ sender, nonce })
    .build();
  const hash = await node.sendTransaction(await Transaction.signAndFinalize(signable, signer));
  const { summary } = await node.waitForTransactionFinalization(hash, 90_000);
  if (!summary) throw new Error(`cannot read the outcome of ${String(hash)}; check the explorer`);
  if (isRejectTransaction(summary)) throw new Error(`${built.receive_name} was rejected on chain (${String(hash)})`);
  return String(hash);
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
