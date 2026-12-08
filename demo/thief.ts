// thief: someone who has stolen scout's wallet key. Needs `pnpm guard` running.
//   pnpm --filter @livery/demo thief
import { AccountAddress, CcdAmount, Transaction, TransactionExpiry } from "@concordium/web-sdk";
import { httpGuard, PaymentRefused } from "@manuelofthenorth/livery-client";
import { LEASH_KEYS, leashSigner, signatureFor, toWire } from "@manuelofthenorth/livery-gate/wire";
import { explorer, testnetNode } from "./src/chain.ts";
import { GUARD_URL, SCOUT_WALLET } from "./src/leash.ts";
import { loadWallet, loadWalletKey } from "./src/wallet.ts";

const stolen = loadWalletKey(SCOUT_WALLET());
const wallet = AccountAddress.fromBase58(stolen.account);
const own = (name: string) => AccountAddress.fromBase58(loadWallet(new URL(`./.keys/${name}.export`, import.meta.url).pathname).account);
const thief = own("mallory-account");
const seller = own("datadesk");
const sponsor = own("facilitator");
const node = testnetNode();
const balance = async () => Number((await node.getAccountInfo(wallet)).accountAmount.microCcdAmount) / 1e6;

console.log(`stolen: the only key scout holds for ${stolen.account} (${await balance()} test CCD)\n`);

console.log("1. Send 100 CCD to the thief, signed with that key");
try {
  const { nonce } = await node.getNextAccountNonce(wallet);
  const transfer = Transaction.transfer({ amount: CcdAmount.fromCcd(100), toAddress: thief }).addMetadata({ sender: wallet, nonce }).build();
  const hash = await node.sendTransaction(await Transaction.signAndFinalize(transfer, leashSigner(LEASH_KEYS.agent, stolen.signKey)));
  console.log(`   ACCEPTED, the wallet is not leashed: ${explorer.transaction(String(hash))}`);
} catch (error) {
  console.log(`   the chain refused it: ${String((error as Error).message).replace(/\s+/g, " ").slice(0, 120)}`);
}

async function askGuard(label: string, to: AccountAddress.Type, ccd: number) {
  console.log(label);
  const { nonce } = await node.getNextAccountNonce(wallet);
  const transaction = toWire(
    Transaction.transfer({ amount: CcdAmount.fromCcd(ccd), toAddress: to })
      .addMetadata({ sender: wallet, nonce, expiry: TransactionExpiry.futureMinutes(1) })
      .addMultiSig(2)
      .addSponsor(sponsor)
      .build(),
  );
  const signature = await signatureFor(transaction, LEASH_KEYS.agent, stolen.signKey);
  try {
    await httpGuard(GUARD_URL)({ transaction, signature });
    console.log("   the guard CO-SIGNED it");
  } catch (error) {
    if (!(error instanceof PaymentRefused)) throw error;
    console.log(`   the guard refused: ${error.code}, ${error.detail}`);
  }
}

await askGuard("2. Ask the guard to co-sign 0.10 CCD to the thief", thief, 0.1);
await askGuard("3. Ask the guard to co-sign 100 CCD to a seller the owner allows", seller, 100);

console.log(`\nbalance now ${await balance()} test CCD`);
process.exit(0);
