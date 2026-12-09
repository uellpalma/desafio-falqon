import { defineConfig } from "vitest/config";

process.loadEnvFile?.("../../.env");

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL:
        process.env.DATABASE_URL_TEST ??
        "postgres://reseerve:reseerve@localhost:5433/reseerve_test",
    },
  },
});
