// Creates a Concordium TESTNET account with the public test identity provider,
// which issues identities from fictional attributes. Safe to re-run: it resumes.
//   pnpm --filter @livery/demo create-account             the owner account
//   pnpm --filter @livery/demo create-account mallory     the impostor's own account
//   also: scout-wallet (pays), datadesk (is paid, anchors receipts), facilitator (sponsors fees), leash-test, atlas-wallet
// Secrets go to demo/.keys/ (gitignored): the 24-word seed and a wallet file for the setup scripts.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  AccountAddress,
  ConcordiumHdWallet,
  createCredentialPayload,
  createIdentityRequestWithKeys,
  getAccountAddress,
  serializeCredentialDeploymentPayload,
  signCredentialTransaction,
  TransactionExpiry,
  type ArInfo,
  type IdentityObjectV1,
  type Versioned,
} from "@concordium/web-sdk";
import { generateMnemonic, mnemonicToSeedSync } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { explorer, testnetNode } from "./src/chain.ts";
import { readJson, writeSecretJson } from "./src/state.ts";

const KEYS = resolve(import.meta.dirname, ".keys");
const PROFILES = {
  owner: { files: "owner", firstName: "Livery", lastName: "Testowner", document: "TEST0000001" },
  mallory: { files: "mallory-account", firstName: "Mallory", lastName: "Testimpostor", document: "TEST0000002" },
  "scout-wallet": { files: "scout-wallet", firstName: "Scout", lastName: "Testwallet", document: "TEST0000003" },
  datadesk: { files: "datadesk", firstName: "Datadesk", lastName: "Testseller", document: "TEST0000004" },
  facilitator: { files: "facilitator", firstName: "Livery", lastName: "Testfacilitator", document: "TEST0000005" },
  "leash-test": { files: "leash", firstName: "Leash", lastName: "Testwallet", document: "TEST0000006" },
  "atlas-wallet": { files: "atlas-wallet", firstName: "Atlas", lastName: "Testwallet", document: "TEST0000007" },
};
const name = process.argv[2] ?? "owner";
const profile = PROFILES[name as keyof typeof PROFILES];
if (!profile) throw new Error(`unknown account "${name}": use one of ${Object.keys(PROFILES).join(", ")}`);
const STATE = resolve(KEYS, `${profile.files}-seed.json`);
const WALLET = resolve(KEYS, `${profile.files}.export`);
const ID_PROVIDER = 0; // "Concordium testnet IP"
const ISSUANCE = "https://id-service.testnet.concordium.com/api/v1/identity";
const VERIFIER_SUBMIT = "https://id-verifier.testnet.concordium.com/api/submit";
// Documented in Concordium/concordium-wallet-proxy; the browser wallet's "Request CCD" button calls it.
const FAUCET = "https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop";
const REDIRECT = "concordiumwallet-example://identity-issuer/callback";

// Deliberately fictional. The test provider asks for made-up attributes, never real ones.
const TEST_ATTRIBUTES = {
  firstName: profile.firstName,
  lastName: profile.lastName,
  sex: "0",
  dob: "19900101",
  countryOfResidence: "DK",
  nationality: "DK",
  idDocType: "1",
  idDocNo: profile.document,
  idDocIssuer: "DK",
  idDocIssuedAt: "20250101",
  idDocExpiresAt: "20301231",
  nationalIdNo: profile.document,
  taxIdNo: profile.document,
  expiry: "2027-12",
};

interface State {
  mnemonic: string;
  codeUri?: string;
  address?: string;
}

// A wallet file without our seed beside it was put there by someone else: never write over it.
if (existsSync(WALLET) && !existsSync(STATE)) {
  console.log(`${name}: keeping the wallet already at ${WALLET}`);
  process.exit(0);
}

const node = testnetNode();
const state: State = readJson<State>(STATE) ?? { mnemonic: generateMnemonic(wordlist, 256) };
writeSecretJson(STATE, state);
// One BIP-39 seed drives both key derivation and the credential, matching the Concordium wallets.
const seedHex = Buffer.from(mnemonicToSeedSync(state.mnemonic)).toString("hex");
const hd = ConcordiumHdWallet.fromHex(seedHex, "Testnet");

async function all<T>(items: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const item of items) out.push(item);
  return out;
}

const ipInfo = (await all(node.getIdentityProviders())).find((p) => p.ipIdentity === ID_PROVIDER);
if (!ipInfo) throw new Error("test identity provider not found on testnet");
const arsInfos: Record<string, ArInfo> = Object.fromEntries(
  (await all(node.getAnonymityRevokers())).map((ar) => [String(ar.arIdentity), ar]),
);
const globalContext = await node.getCryptographicParameters();

const get = (url: string) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60_000) });

/** Follows redirects until one points back at the wallet, and returns that URL. */
async function followToWallet(response: Response, from: string): Promise<string> {
  let base = from;
  for (let hop = 0; hop < 8; hop++) {
    const location = response.headers.get("location");
    if (!location) throw new Error(`identity provider stopped at HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const next = new URL(location, base).toString();
    if (next.startsWith(REDIRECT)) return next;
    base = next;
    response = await get(next);
  }
  throw new Error("too many redirects from the identity provider");
}

async function requestIdentity(): Promise<string> {
  const idObjectRequest = createIdentityRequestWithKeys({
    ipInfo: ipInfo!,
    globalContext,
    arsInfos,
    arThreshold: 2,
    prfKey: hd.getPrfKey(ID_PROVIDER, 0).toString("hex"),
    idCredSec: hd.getIdCredSec(ID_PROVIDER, 0).toString("hex"),
    blindingRandomness: hd.getSignatureBlindingRandomness(ID_PROVIDER, 0).toString("hex"),
  });
  const query = new URLSearchParams({
    response_type: "code",
    redirect_uri: REDIRECT,
    scope: "identity",
    state: JSON.stringify({ idObjectRequest }),
  });

  let url = `${ISSUANCE}?${query}`;
  let page = await get(url);
  while (page.headers.get("location")) {
    url = new URL(page.headers.get("location")!, url).toString();
    page = await get(url);
  }
  const html = await page.text();
  const hidden = Object.fromEntries(
    [...html.matchAll(/<input[^>]*type="hidden"[^>]*name="([^"]+)"[^>]*value="([^"]*)"/g)].map((m) => [m[1]!, m[2]!]),
  );
  if (!hidden.id_cred_pub) throw new Error("unexpected identity form");

  const submitted = await fetch(VERIFIER_SUBMIT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...hidden, ...TEST_ATTRIBUTES }),
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  const callback = new URL(await followToWallet(submitted, VERIFIER_SUBMIT));
  const result = new URLSearchParams(callback.hash.slice(1) || callback.search);
  const codeUri = result.get("code_uri");
  if (!codeUri) throw new Error(`identity request failed: ${result.get("error") ?? callback.toString()}`);
  return codeUri;
}

async function identityObject(codeUri: string): Promise<IdentityObjectV1> {
  for (let attempt = 0; attempt < 60; attempt++) {
    const body = (await (await get(codeUri)).json()) as {
      status: string;
      detail?: string;
      token?: { identityObject: Versioned<IdentityObjectV1> };
    };
    if (body.status === "done" && body.token) return body.token.identityObject.value;
    if (body.status === "error") throw new Error(`identity issuance failed: ${body.detail ?? "no detail"}`);
    await new Promise((done) => setTimeout(done, 5000));
  }
  throw new Error("identity still pending after 5 minutes; re-run to keep waiting");
}

if (!state.address) {
  if (!state.codeUri) {
    console.log("requesting a test identity...");
    state.codeUri = await requestIdentity();
    writeSecretJson(STATE, state);
  }
  console.log("waiting for the identity...");
  const idObject = await identityObject(state.codeUri);

  const expiry = TransactionExpiry.futureMinutes(60);
  const payload = createCredentialPayload(
    {
      ipInfo,
      globalContext,
      arsInfos,
      idObject,
      revealedAttributes: [],
      seedAsHex: seedHex,
      net: "Testnet",
      identityIndex: 0,
      credNumber: 0,
    },
    expiry,
  );
  const signKey = hd.getAccountSigningKey(ID_PROVIDER, 0, 0).toString("hex");
  const signature = await signCredentialTransaction({ expiry, unsignedCdi: payload.unsignedCdi }, signKey);
  const address = getAccountAddress(payload.unsignedCdi.credId).toString();

  writeSecretJson(WALLET, {
    type: "livery-testnet-account",
    v: 1,
    environment: "testnet",
    value: {
      address,
      accountKeys: {
        keys: { 0: { keys: { 0: { signKey, verifyKey: hd.getAccountPublicKey(ID_PROVIDER, 0, 0).toString("hex") } }, threshold: 1 } },
        threshold: 1,
      },
      credentials: { 0: payload.unsignedCdi.credId },
    },
  });

  console.log("deploying the account...");
  const hash = await node.sendCredentialDeploymentTransaction(serializeCredentialDeploymentPayload([signature], payload), expiry);
  await node.waitForTransactionFinalization(hash, 120_000);
  state.address = address;
  writeSecretJson(STATE, state);
}

const address = AccountAddress.fromBase58(state.address);
const balance = async () => Number((await node.getAccountInfo(address)).accountAmount.microCcdAmount) / 1e6;
let ccd = await balance();
// --no-drop only creates the account, for a caller that asks the faucet one account at a time.
if (ccd === 0 && !process.argv.includes("--no-drop")) {
  console.log("requesting test CCD (one drop per account)...");
  let problem = "";
  for (let attempt = 0; attempt < 3 && ccd === 0; attempt++) {
    const drop = await fetch(`${FAUCET}/${state.address}`, { method: "PUT", signal: AbortSignal.timeout(60_000) });
    problem = drop.ok ? "it accepted the request but nothing arrived" : `HTTP ${drop.status} ${(await drop.text()).slice(0, 200)}`;
    for (let waited = 0; waited < 20 && ccd === 0; waited++) {
      await new Promise((done) => setTimeout(done, 3000));
      ccd = await balance();
    }
  }
  if (ccd === 0) {
    console.error(`the faucet did not fund ${name} (${state.address}): ${problem}\nRun this again later, or send that account test CCD from another testnet wallet.`);
    process.exit(1);
  }
}
console.log(`${name} account  ${state.address}`);
console.log(`balance        ${ccd} test CCD`);
console.log(`explorer       ${explorer.account(state.address)}`);
console.log(`wallet file    ${WALLET}`);
process.exit(0);
