import { readFileSync } from "node:fs";
import { buildAccountSigner, parseWallet } from "@concordium/web-sdk";

/** Loads a testnet wallet export and returns its address and signer. */
export function loadWallet(path: string) {
  const wallet = parseWallet(readFileSync(path, "utf8"));
  if (wallet.environment !== "testnet") throw new Error(`refusing a ${wallet.environment} wallet export`);
  return { account: wallet.value.address, signer: buildAccountSigner(wallet) };
}
