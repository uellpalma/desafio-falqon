import { defineConfig } from "vitest/config";

process.loadEnvFile?.("../../.env");

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    // Todas as suítes usam o mesmo banco e limpam as tabelas entre testes: arquivos em série.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      DATABASE_URL:
        process.env.DATABASE_URL_TEST ??
        "postgres://reseerve:reseerve@localhost:5433/reseerve_test",
    },
  },
});
