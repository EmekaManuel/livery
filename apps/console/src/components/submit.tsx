"use client";

import { useFormStatus } from "react-dom";

/** A submit button that waits out the chain: a transaction takes some seconds to become final. */
export function Submit({ children, tone, name, value }: { children: React.ReactNode; tone?: "reject" | "quiet"; name?: string; value?: string }) {
  const { pending, data } = useFormStatus();
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <button type="submit" className={tone} name={name} value={value} disabled={pending}>
      {mine ? "Waiting for the chain…" : children}
    </button>
  );
}
