import { readFileSync } from "node:fs";
import { buildAccountSigner, parseWallet } from "@concordium/web-sdk";

function readWallet(path: string) {
  const wallet = parseWallet(readFileSync(path, "utf8"));
  if (wallet.environment !== "testnet") throw new Error(`refusing a ${wallet.environment} wallet export`);
  return wallet;
}

/** Loads a testnet wallet export and returns its address and signer. */
export function loadWallet(path: string) {
  const wallet = readWallet(path);
  return { account: wallet.value.address, signer: buildAccountSigner(wallet) };
}

/** The first key of a testnet wallet export on its own, as the agent holds it once the wallet needs two. */
export function loadWalletKey(path: string) {
  const wallet = readWallet(path);
  const keys = wallet.value as unknown as { accountKeys: { keys: Record<number, { keys: Record<number, { signKey: string; verifyKey: string }> }> } };
  const key = keys.accountKeys.keys[0]?.keys[0];
  if (!key) throw new Error("the wallet export has no key at position 0");
  return { account: wallet.value.address, signKey: key.signKey, verifyKey: key.verifyKey };
}
