import {
  AccountAddress,
  CcdAmount,
  isRejectTransaction,
  Transaction,
  type AccountSigner,
  ContractAddress,
  DataBlob,
  Energy,
  Parameter,
  ReceiveName,
  type SequenceNumber,
  type TransactionHash,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";

export const NODE_HOST = "grpc.testnet.concordium.com";
export const NODE_PORT = 20000;

export const testnetNode = () => retryingReads(new ConcordiumGRPCNodeClient(NODE_HOST, NODE_PORT, credentials.createSsl()));

/** Runs a read again if the connection failed underneath it, as happens to one that has sat idle. */
export async function retrying<T>(read: () => Promise<T>, attempts = 3, pauseMs = 300): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await read();
    } catch (error) {
      if (attempt >= attempts || (error as { code?: unknown }).code !== "UNAVAILABLE") throw error;
      await new Promise((done) => setTimeout(done, pauseMs * attempt));
    }
  }
}

/** Calls that only look, and so are safe to repeat. Submitting is never one of them. */
const READ = /^(get|invoke|waitFor)/;

function retryingReads(node: ConcordiumGRPCNodeClient): ConcordiumGRPCNodeClient {
  return new Proxy(node, {
    get(target, name) {
      const value = Reflect.get(target, name) as unknown;
      if (typeof value !== "function") return value;
      if (typeof name !== "string" || !READ.test(name)) return value.bind(target) as unknown;
      return (...args: unknown[]) => {
        const first = Reflect.apply(value, target, args) as unknown;
        // Streams are returned as they are; only a single answer can be asked for again.
        if (!(first instanceof Promise)) return first;
        let pending: Promise<unknown> | null = first;
        return retrying(() => {
          const call = pending ?? (Reflect.apply(value, target, args) as Promise<unknown>);
          pending = null;
          return call;
        });
      };
    },
  });
}

export interface ContractCall {
  address: ContractAddress.Type;
  receiveName: ReceiveName.Type;
  parameter: Parameter.Type;
  energy: Energy.Type;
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

export function toContractCall(built: BuiltCall): ContractCall {
  if (built.network !== "testnet") throw new Error(`refusing a ${built.network} payload`);
  return {
    address: ContractAddress.create(built.contract_address.index, built.contract_address.subindex),
    receiveName: ReceiveName.fromString(built.receive_name),
    parameter: Parameter.fromHexString(built.parameter_hex),
    energy: Energy.create(built.suggested_energy),
  };
}

/** The last submission per account, so two never take the same nonce. */
const queues = new Map<string, Promise<unknown>>();

function inTurn<T>(account: string, work: () => Promise<T>): Promise<T> {
  const next = (queues.get(account) ?? Promise.resolve()).then(work, work);
  queues.set(account, next.catch(() => null));
  return next;
}

/** Signs one contract update, submits it and waits until it is final. */
export async function sendUpdate(node: ConcordiumGRPCNodeClient, from: { account: string; signer: AccountSigner }, call: ContractCall) {
  const hash = await inTurn(from.account, async () => {
    const sender = AccountAddress.fromBase58(from.account);
    const { nonce } = await node.getNextAccountNonce(sender);
    const signable = Transaction.updateContract(
      { amount: CcdAmount.zero(), address: call.address, receiveName: call.receiveName, message: call.parameter },
      call.energy,
    )
      .addMetadata({ sender, nonce })
      .build();
    return node.sendTransaction(await Transaction.signAndFinalize(signable, from.signer));
  });
  return finalized(node, hash, String(call.receiveName));
}

async function finalized(node: ConcordiumGRPCNodeClient, hash: TransactionHash.Type, what: string) {
  const { summary } = await node.waitForTransactionFinalization(hash, 90_000);
  if (!summary) throw new Error(`cannot read the outcome of ${String(hash)}; check the explorer`);
  if (isRejectTransaction(summary)) throw new Error(`${what} was rejected on chain (${String(hash)})`);
  return String(hash);
}

type Party = { account: string; signer: AccountSigner };

/** Signs with the sender and the sponsor and submits, one transaction per sender at a time. */
function sponsored(
  node: ConcordiumGRPCNodeClient,
  from: Party,
  sponsor: Party,
  build: (metadata: { sender: AccountAddress.Type; nonce: SequenceNumber.Type }, sponsor: AccountAddress.Type) => Transaction.Signable,
) {
  return inTurn(from.account, async () => {
    const sender = AccountAddress.fromBase58(from.account);
    const { nonce } = await node.getNextAccountNonce(sender);
    const signable = build({ sender, nonce }, AccountAddress.fromBase58(sponsor.account));
    const mine = await Transaction.sign(signable, from.signer);
    const signed = await Transaction.sponsor(mine as Parameters<typeof Transaction.sponsor>[0], sponsor.signer);
    return node.sendTransaction(Transaction.finalize(signed as Parameters<typeof Transaction.finalize>[0]));
  });
}

/** Like `sendUpdate`, with the fee paid by a sponsor, so the sender needs no CCD. */
export async function sendSponsoredUpdate(node: ConcordiumGRPCNodeClient, from: Party, sponsor: Party, call: ContractCall) {
  const update = { amount: CcdAmount.zero(), address: call.address, receiveName: call.receiveName, message: call.parameter };
  const hash = await sponsored(node, from, sponsor, (metadata, payer) =>
    Transaction.updateContract(update, call.energy).addMetadata(metadata).addSponsor(payer).build(),
  );
  return finalized(node, hash, String(call.receiveName));
}

/** Records bytes on chain under the sender's signature, with the fee paid by a sponsor. */
export async function sendSponsoredData(node: ConcordiumGRPCNodeClient, from: Party, sponsor: Party, data: Uint8Array) {
  const blob = { data: new DataBlob(Uint8Array.from(data).buffer) };
  const hash = await sponsored(node, from, sponsor, (metadata, payer) => Transaction.registerData(blob).addMetadata(metadata).addSponsor(payer).build());
  return finalized(node, hash, "the note");
}
