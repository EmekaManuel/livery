import { AccountAddress, type AccountSigner } from "@concordium/web-sdk";
import { CONCORDIUM_TESTNET_CAIP2 } from "@x402/concordium";
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import type { SchemeNetworkClient } from "@x402/core/types";

/** Turns a 402 response into the headers that pay it. */
export type Payer = (required: Response) => Promise<Record<string, string>>;

/** The buyer's own side declined to pay, for example the wallet's guard. */
export class PaymentRefused extends Error {
  constructor(
    readonly code: string,
    readonly detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}

/** Pays in testnet CCD from the wallet registered to the agent. For a wallet one key can spend from. */
export function concordiumPayer(wallet: { account: string; signer: AccountSigner }): Payer {
  return payWith(new ExactConcordiumScheme({ accountAddress: AccountAddress.fromBase58(wallet.account), signer: wallet.signer }));
}

/** Answers a 402 using `scheme` for testnet CCD. Nothing else is ever signed. */
export function payWith(scheme: SchemeNetworkClient): Payer {
  const client = new x402Client()
    .register(CONCORDIUM_TESTNET_CAIP2, scheme)
    // How much may be spent is the owner's mandate, which the gate and the guard enforce.
    .setSpendControls({ allowedAssets: [{ network: CONCORDIUM_TESTNET_CAIP2, asset: "CCD" }] });
  const http = new x402HTTPClient(client);
  return async (response) => {
    const required = http.getPaymentRequiredResponse((name) => response.headers.get(name));
    return http.encodePaymentSignatureHeader(await http.createPaymentPayload(required));
  };
}
