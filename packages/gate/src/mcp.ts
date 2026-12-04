export type Network = "testnet";

export interface RegistryOptions {
  url?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export const DEFAULT_MCP_URL = "https://agent-registry-mcp.concordium.com/mcp";

export class RegistryError extends Error {}
/** The service ran the tool and refused the input, as opposed to being unreachable or wrong. */
export class RegistryToolError extends RegistryError {}

/**
 * Minimal JSON-RPC client for the Agent Registry MCP service.
 * The hosted service defaults to mainnet and ignores `?network=` on /mcp,
 * so `network: "testnet"` is added to every call and cannot be overridden.
 */
export function createRegistry(options: RegistryOptions = {}) {
  const url = options.url ?? DEFAULT_MCP_URL;
  const doFetch = options.fetch ?? fetch;
  const network: Network = "testnet";
  let id = 0;

  async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const res = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++id,
        method: "tools/call",
        params: { name, arguments: { ...args, network } },
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
    });
    if (!res.ok) throw new RegistryError(`${name}: HTTP ${res.status}`);

    const body = (await res.json()) as {
      error?: unknown;
      result?: { isError?: boolean; content?: { text?: string }[] };
    };
    const text = body.result?.content?.[0]?.text;
    if (body.result?.isError) throw new RegistryToolError(`${name}: ${text ?? "tool error"}`);
    if (body.error || text === undefined) {
      throw new RegistryError(`${name}: ${text ?? JSON.stringify(body.error ?? body)}`);
    }

    const value = JSON.parse(text) as T & { network?: string };
    if (value && typeof value === "object" && value.network && value.network !== network) {
      throw new RegistryError(`${name}: answered from ${value.network}, expected ${network}`);
    }
    return value;
  }

  return { call, network };
}

export interface Registry {
  call<T>(name: string, args?: Record<string, unknown>): Promise<T>;
}
