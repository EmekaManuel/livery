import { AccountAddress, ContractAddress, Energy, Parameter, ReceiveName } from "@concordium/web-sdk";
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
