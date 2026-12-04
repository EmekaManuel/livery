import { AccountAddress, type AccountSigner } from "@concordium/web-sdk";
import { CONCORDIUM_TESTNET_CAIP2 } from "@x402/concordium";
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { x402Client, x402HTTPClient } from "@x402/core/client";

/** Turns a 402 response into the headers that pay it. */
export type Payer = (required: Response) => Promise<Record<string, string>>;

/** Pays in testnet CCD from the wallet registered to the agent. Nothing else is signed. */
export function concordiumPayer(wallet: { account: string; signer: AccountSigner }): Payer {
  const scheme = new ExactConcordiumScheme({ accountAddress: AccountAddress.fromBase58(wallet.account), signer: wallet.signer });
  const client = new x402Client()
    .register(CONCORDIUM_TESTNET_CAIP2, scheme)
    // How much may be spent is the owner's mandate, which the gate enforces.
    .setSpendControls({ allowedAssets: [{ network: CONCORDIUM_TESTNET_CAIP2, asset: "CCD" }] });
  const http = new x402HTTPClient(client);
  return async (response) => {
    const required = http.getPaymentRequiredResponse((name) => response.headers.get(name));
    return http.encodePaymentSignatureHeader(await http.createPaymentPayload(required));
  };
}
