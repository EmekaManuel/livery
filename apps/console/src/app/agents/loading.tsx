import { PageHead } from "../../components/parts.tsx";

/** Reading the registry and the Ledger takes a few seconds. */
export default function Loading() {
  return (
    <>
      <PageHead eyebrow="Owner" title="My agents">
        Reading the registry and the Ledger on testnet…
      </PageHead>
      <div className="stack" aria-busy="true">
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
    </>
  );
}
