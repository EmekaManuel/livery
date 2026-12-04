import type { AccountSigner } from "@concordium/web-sdk";
import { CONCORDIUM_TESTNET_CAIP2, toConcordiumFacilitatorSigner } from "@x402/concordium";
import { ExactConcordiumScheme } from "@x402/concordium/exact/facilitator";
import { x402Facilitator } from "@x402/core/facilitator";
import type { FacilitatorClient } from "@x402/core/server";
import { NODE_HOST, NODE_PORT } from "./chain.ts";

/**
 * A testnet x402 facilitator running inside the seller's process. Its account sponsors the fee,
 * so it must be neither the buyer nor the seller.
 */
export function localFacilitator(sponsor: { account: string; signer: AccountSigner }): FacilitatorClient {
  const signer = toConcordiumFacilitatorSigner(sponsor.account, sponsor.signer, { host: NODE_HOST, port: NODE_PORT, useTls: true });
  const facilitator = new x402Facilitator().register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme({ signer }));
  return {
    verify: (payload, requirements) => facilitator.verify(payload, requirements),
    settle: (payload, requirements) => facilitator.settle(payload, requirements),
    getSupported: async () => facilitator.getSupported() as Awaited<ReturnType<FacilitatorClient["getSupported"]>>,
  };
}
