import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: { FIRST_RECEIPT_NUMBER: "1" },
    globalSetup: "./test/globalSetup.ts",
    setupFiles: "./test/setup.ts",
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
