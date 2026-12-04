import { describe, expect, it } from "vitest";
import { createRegistry, RegistryError } from "./mcp.ts";

function fakeFetch(result: unknown) {
  const sent: { params: { arguments: Record<string, unknown> } }[] = [];
  const fetch = (async (_url: unknown, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ jsonrpc: "2.0", id: 1, result });
  }) as typeof globalThis.fetch;
  return { fetch, sent };
}

const text = (value: unknown) => ({ content: [{ type: "text", text: JSON.stringify(value) }] });

describe("registry client", () => {
  it("sends network=testnet on every call, even if the caller passes mainnet", async () => {
    const fake = fakeFetch(text({ network: "testnet", active: true }));
    await createRegistry({ fetch: fake.fetch }).call("is_active", { token_id: 1, network: "mainnet" });
    expect(fake.sent[0]?.params.arguments).toEqual({ token_id: 1, network: "testnet" });
  });

  it("rejects an answer from another network", async () => {
    const fake = fakeFetch(text({ network: "mainnet" }));
    await expect(createRegistry({ fetch: fake.fetch }).call("agent_of")).rejects.toThrow(RegistryError);
  });

  it("passes a null result through", async () => {
    const fake = fakeFetch(text(null));
    await expect(createRegistry({ fetch: fake.fetch }).call("owner_of_key")).resolves.toBeNull();
  });

  it("surfaces tool errors", async () => {
    const fake = fakeFetch({ isError: true, content: [{ type: "text", text: "bad checksum" }] });
    await expect(createRegistry({ fetch: fake.fetch }).call("agent_of")).rejects.toThrow("bad checksum");
  });
});
