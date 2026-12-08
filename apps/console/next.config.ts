import { resolve } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@manuelofthenorth/livery-gate"],
  // The SDK loads WebAssembly from beside its own files.
  serverExternalPackages: ["@concordium/web-sdk"],
  turbopack: { root: resolve(import.meta.dirname, "../..") },
  devIndicators: false,
};

export default config;
