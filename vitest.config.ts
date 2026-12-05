import { defineConfig } from "vitest/config";

export default defineConfig({
  // Generous, so a busy machine does not fail tests that wait on real timers and local servers.
  test: { include: ["{packages,apps,demo}/**/*.test.ts"], exclude: ["**/node_modules/**"], testTimeout: 20_000 },
});
