import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/", "**/.next/", "**/target/", "brand/", "**/node_modules/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ["scripts/**/*.mjs", "site/*.mjs", "demo-video/scripts/*.mjs"], languageOptions: { globals: { process: "readonly", console: "readonly", fetch: "readonly", AbortSignal: "readonly", URL: "readonly", Buffer: "readonly", setTimeout: "readonly", window: "readonly", document: "readonly" } } },
);
