// Stand-ins for the x402 facilitator and the paying wallet: same protocol, no chain.
import type { Payer } from "@livery/client";
import { CONCORDIUM_TESTNET_CAIP2 } from "@x402/concordium";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import type { FacilitatorClient } from "@x402/core/server";

export function fakeFacilitator() {
  const state = {
    /** Prices, in microCCD, of every payment settled. */
    settled: [] as string[],
    verified: 0,
    failSettlement: null as null | { transaction: string },
  };
  const client: FacilitatorClient = {
    getSupported: async () => ({
      kinds: [{ x402Version: 2, scheme: "exact", network: CONCORDIUM_TESTNET_CAIP2, extra: { feePayer: "sponsor-account" } }],
      extensions: [],
      signers: {},
    }),
    verify: async () => ((state.verified += 1), { isValid: true, payer: "payer" }),
    settle: async (_payload, requirements) => {
      if (state.failSettlement) {
        return { success: false, errorReason: "test_failure", network: CONCORDIUM_TESTNET_CAIP2, ...state.failSettlement };
      }
      state.settled.push(requirements.amount);
      return { success: true, transaction: `tx-${state.settled.length}`, network: CONCORDIUM_TESTNET_CAIP2, payer: "payer" };
    },
  };
  return { client, state };
}

export function fakePayer(sender: string): Payer {
  return async (response) => {
    const required = decodePaymentRequiredHeader(response.headers.get("payment-required")!);
    const accepted = required.accepts[0]!;
    return {
      "PAYMENT-SIGNATURE": encodePaymentSignatureHeader({
        x402Version: 2,
        resource: required.resource,
        accepted,
        payload: { signedTransaction: { header: { sender } } },
      }),
    };
  };
}
