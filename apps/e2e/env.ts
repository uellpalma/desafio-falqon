// Portas e banco próprios do E2E, para não colidir com o `pnpm dev` nem com os testes da API.
export const WEB_PORT = process.env.E2E_WEB_PORT ?? "5174";
export const API_PORT = process.env.E2E_API_PORT ?? "3334";
export const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://reseerve:reseerve@localhost:5433/reseerve_e2e";
