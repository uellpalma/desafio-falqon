import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { E2E_DATABASE_URL } from "./env";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Cria um admin novo a cada execução, pelo mesmo CLI do README (`admin:create`). E-mail e senha
 * vão para os testes por variáveis de ambiente; a senha é aleatória e não aparece no log.
 */
export default function globalSetup() {
  const runId = `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const email = `admin-${runId}@e2e.local`;
  const password = randomBytes(18).toString("base64url");

  execFileSync(
    "pnpm",
    ["--filter", "@reseerve/api", "admin:create", "--email", email, "--name", "Admin E2E"],
    {
      cwd: repoRoot,
      env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, ADMIN_PASSWORD: password },
      stdio: ["ignore", "ignore", "inherit"],
    },
  );

  process.env.E2E_RUN_ID = runId;
  process.env.E2E_ADMIN_EMAIL = email;
  process.env.E2E_ADMIN_PASSWORD = password;
}
