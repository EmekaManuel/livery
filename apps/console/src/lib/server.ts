// Server side only: it reads the owner's wallet. Testnet demo, on the owner's own machine.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccountAddress, buildAccountSigner, parseWallet } from "@concordium/web-sdk";
import {
  createOwnerDesk,
  createRegistry,
  ledgerCall,
  readIncidents,
  resolveIncidentParameter,
  sendSponsoredData,
  sendSponsoredUpdate,
  testnetNode,
} from "@manuelofthenorth/livery-gate/console";

const ROOT = resolve(/*turbopackIgnore: true*/ process.cwd(), "../..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));

export const SELLER_URL = process.env.SELLER_URL || "http://127.0.0.1:4021";
export const EXPLORER = "https://ccdexplorer.io/testnet";

function wallet(variable: string, file: string) {
  const path = resolve(/*turbopackIgnore: true*/ ROOT, process.env[variable] || `demo/.keys/${file}.export`);
  const parsed = parseWallet(readFileSync(path, "utf8"));
  if (parsed.environment !== "testnet") throw new Error(`refusing a ${parsed.environment} wallet export`);
  return { account: parsed.value.address, signer: buildAccountSigner(parsed) };
}

export const node = testnetNode();
export const ledgerIndex = process.env.LEDGER_INDEX ? BigInt(process.env.LEDGER_INDEX) : undefined;

export function ownerDesk() {
  const owner = wallet("OWNER_WALLET_EXPORT", "owner");
  // The sponsor pays the fees, so the owner needs no CCD to recall an agent.
  const sponsor = wallet("FACILITATOR_WALLET_EXPORT", "facilitator");
  return createOwnerDesk({
    owner: owner.account,
    registry: createRegistry({ url: process.env.MCP_URL }),
    chain: {
      send: (call) => sendSponsoredUpdate(node, owner, sponsor, call),
      record: (data) => sendSponsoredData(node, owner, sponsor, data),
      ledger:
        ledgerIndex === undefined
          ? undefined
          : {
              index: ledgerIndex,
              incidents: () => readIncidents(node, ledgerIndex),
              resolveCall: (id, action) => ledgerCall(node, ledgerIndex, "resolveIncident", resolveIncidentParameter(id, action), owner.account),
            },
    },
  });
}

export async function balanceCcd(account: string): Promise<string> {
  const info = await node.getAccountInfo(AccountAddress.fromBase58(account));
  return (Number(info.accountAmount.microCcdAmount) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 });
}
