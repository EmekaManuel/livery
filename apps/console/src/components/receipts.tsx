import type { Receipt } from "@manuelofthenorth/livery-gate";
import { formatCcd } from "@manuelofthenorth/livery-gate/console";
import { short, Tag, Tx, when } from "./parts.tsx";

/** The gate's verdicts, newest first. With `pick`, each row can be ticked as evidence. */
export function Receipts({ receipts, pick }: { receipts: Receipt[]; pick?: boolean }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {pick ? <th aria-label="Pick" /> : null}
            <th>#</th>
            <th>Verdict</th>
            <th>Route</th>
            <th>CCD</th>
            <th>Badge</th>
            <th>Time</th>
            <th>Payment</th>
          </tr>
        </thead>
        <tbody>
          {receipts.map((r) => (
            <tr key={r.id}>
              {pick ? (
                <td>
                  <input type="checkbox" name="receipt" value={r.id} aria-label={`receipt ${r.id}`} />
                </td>
              ) : null}
              <td className="mono muted">{r.id}</td>
              <td>
                <Tag tone={r.verdict === "ALLOW" ? "pass" : "reject"}>{r.verdict}</Tag>
              </td>
              <td className="mono">{r.route}</td>
              <td className="mono">{formatCcd(BigInt(r.amount))}</td>
              <td className="mono" title={r.badge}>{short(r.badge)}</td>
              <td className="muted">{when(r.at)}</td>
              <td>{r.tx ? <Tx hash={r.tx} /> : <span className="muted">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
