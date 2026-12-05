// The gate's checks and the two things that make it hard to cheat.
import type { Metadata } from "next";
import { PageHead, Tag } from "../../components/parts.tsx";

export const metadata: Metadata = { title: "How it works" };

const CHECKS = [
  ["The signature matches the key and this request", "BAD_SIGNATURE"],
  ["The nonce is known, unused and unexpired", "NONCE_REUSED"],
  ["The key has an active binding to an account", "NOT_BOUND"],
  ["The badge presented is an agent in the registry", "BADGE_MISMATCH"],
  ["That agent is not revoked", "REVOKED"],
  ["The key backs that agent, under the same owner", "BADGE_MISMATCH"],
  ["The Agent Card matches its on-chain hash", "CARD_TAMPERED"],
  ["The owner has not paused the agent", "PAUSED"],
  ["The mandate allows this seller and this price", "MANDATE_EXCEEDED"],
  ["A payment is attached", "PAYMENT_REQUIRED"],
  ["The payment comes from the agent's registered wallet", "PAYER_MISMATCH"],
  ["Today's total stays within the daily cap", "MANDATE_EXCEEDED"],
] as const;

const PARTS = [
  ["The leash", "The agent's wallet needs two of three keys: agent, guard and owner. The guard signs only for listed payees, within the caps."],
  ["The judge", "An impostor's signature names the badge it claims. The Ledger contract checks it against both registries and records who signed."],
  ["The receipts", "Every verdict is recorded. The seller writes their Merkle root on chain, so records cannot be quietly changed later."],
] as const;

export default function HowItWorks() {
  return (
    <>
      <PageHead eyebrow="How it works" title={<>Checked in order. <em>Stopped at the first failure.</em></>}>
        If the registry cannot be reached, the gate serves nothing.
      </PageHead>
      <div className="card scroll">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Check</th>
              <th>Otherwise</th>
            </tr>
          </thead>
          <tbody>
            {CHECKS.map(([check, code], i) => (
              <tr key={check}>
                <td className="mono muted">{i + 1}</td>
                <td className="wraps">{check}</td>
                <td>
                  <Tag tone="reject">{code}</Tag>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="section">
        <div className="columns">
          {PARTS.map(([title, text]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
