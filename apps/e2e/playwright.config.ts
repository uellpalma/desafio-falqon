import { defineConfig, devices } from "@playwright/test";

// Portas próprias para o E2E, para não colidir com o `pnpm dev`.
const WEB_PORT = process.env.E2E_WEB_PORT ?? "5174";
const API_PORT = process.env.E2E_API_PORT ?? "3334";
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: WEB_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Sobe API e Web automaticamente. Requer o Postgres ativo: `pnpm db:up`.
  webServer: [
    {
      command: "pnpm --filter @reseerve/api dev",
      url: `${API_URL}/health`,
      env: { PORT: API_PORT, CORS_ORIGIN: WEB_URL },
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
