import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["{packages,apps,demo}/**/*.test.ts"], exclude: ["**/node_modules/**"] },
});
