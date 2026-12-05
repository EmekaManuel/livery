import type { AccountSigner } from "@concordium/web-sdk";
import { CONCORDIUM_TESTNET_CAIP2, toConcordiumFacilitatorSigner, type FacilitatorConcordiumSigner } from "@x402/concordium";
import { ExactConcordiumScheme } from "@x402/concordium/exact/facilitator";
import { x402Facilitator } from "@x402/core/facilitator";
import type { FacilitatorClient } from "@x402/core/server";
import { NODE_HOST, NODE_PORT, retrying } from "./chain.ts";

/** The library keeps one node connection. Its lookups are asked again if that has dropped; submitting is not. */
export function steadySigner(signer: FacilitatorConcordiumSigner): FacilitatorConcordiumSigner {
  return {
    ...signer,
    getAccountInfo: (...args) => retrying(() => signer.getAccountInfo(...args)),
    getTokenBalance: (...args) => retrying(() => signer.getTokenBalance(...args)),
    getTokenDecimals: (...args) => retrying(() => signer.getTokenDecimals(...args)),
    waitForFinalization: (...args) => retrying(() => signer.waitForFinalization(...args)),
  };
}

/**
 * A testnet x402 facilitator running inside the seller's process. Its account sponsors the fee,
 * so it must be neither the buyer nor the seller.
 */
export function localFacilitator(sponsor: { account: string; signer: AccountSigner }): FacilitatorClient {
  const signer = steadySigner(toConcordiumFacilitatorSigner(sponsor.account, sponsor.signer, { host: NODE_HOST, port: NODE_PORT, useTls: true }));
  const facilitator = new x402Facilitator().register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme({ signer }));
  return {
    verify: (payload, requirements) => facilitator.verify(payload, requirements),
    settle: (payload, requirements) => facilitator.settle(payload, requirements),
    getSupported: async () => facilitator.getSupported() as Awaited<ReturnType<FacilitatorClient["getSupported"]>>,
  };
}
