import { redirect } from "next/navigation";

export interface Flash {
  ok?: string;
  error?: string;
  tx?: string;
}

/** Runs an action and returns to the page with what happened. */
export async function run(path: string, work: () => Promise<{ ok: string; tx?: string }>): Promise<never> {
  let flash: Flash;
  try {
    flash = await work();
  } catch (error) {
    console.error("console action failed", error);
    flash = { error: error instanceof Error ? error.message.slice(0, 300) : "something went wrong" };
  }
  redirect(`${path}?${new URLSearchParams(flash as Record<string, string>)}`);
}

export function field(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}
