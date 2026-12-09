import { defineConfig, devices } from "@playwright/test";
import { API_PORT, API_URL, E2E_DATABASE_URL, WEB_PORT, WEB_URL } from "./env";

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  // Cria um admin único para esta execução (os dados de cada teste usam nomes únicos).
  globalSetup: "./global-setup.ts",
  use: {
    baseURL: WEB_URL,
    locale: "pt-BR",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Sobe API e Web automaticamente. Requer o Postgres ativo: `pnpm db:up`.
  // A API usa um banco dedicado, criado e migrado pelo `db:prepare` antes de subir.
  webServer: [
    {
      command: "pnpm --filter @reseerve/api db:prepare && pnpm --filter @reseerve/api dev",
      url: `${API_URL}/health`,
      env: { PORT: API_PORT, CORS_ORIGIN: WEB_URL, DATABASE_URL: E2E_DATABASE_URL },
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
    {
      command: `pnpm --filter @reseerve/web dev --host 127.0.0.1`,
      url: WEB_URL,
      env: { WEB_PORT, API_PROXY_TARGET: API_URL },
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
