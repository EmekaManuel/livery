import {
  AccountAddress,
  CcdAmount,
  isRejectTransaction,
  Transaction,
  type AccountSigner,
  type ContractAddress,
  type Energy,
  type Parameter,
  type ReceiveName,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";

export const NODE_HOST = "grpc.testnet.concordium.com";
export const NODE_PORT = 20000;

export const testnetNode = () => new ConcordiumGRPCNodeClient(NODE_HOST, NODE_PORT, credentials.createSsl());

export interface ContractCall {
  address: ContractAddress.Type;
  receiveName: ReceiveName.Type;
  parameter: Parameter.Type;
  energy: Energy.Type;
}

/** Signs one contract update, submits it and waits until it is final. */
export async function sendUpdate(node: ConcordiumGRPCNodeClient, from: { account: string; signer: AccountSigner }, call: ContractCall) {
  const sender = AccountAddress.fromBase58(from.account);
  const { nonce } = await node.getNextAccountNonce(sender);
  const signable = Transaction.updateContract(
    { amount: CcdAmount.zero(), address: call.address, receiveName: call.receiveName, message: call.parameter },
    call.energy,
  )
    .addMetadata({ sender, nonce })
    .build();
  const hash = await node.sendTransaction(await Transaction.signAndFinalize(signable, from.signer));
  const { summary } = await node.waitForTransactionFinalization(hash, 90_000);
  if (!summary) throw new Error(`cannot read the outcome of ${String(hash)}; check the explorer`);
  if (isRejectTransaction(summary)) throw new Error(`${String(call.receiveName)} was rejected on chain (${String(hash)})`);
  return String(hash);
}
