import { healthResponseSchema } from "@reseerve/shared";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import type { Database } from "../src/db/client";
import { db, sql } from "../src/db/client";

const app = createApp({ db, corsOrigin: "http://localhost:5173", logRequests: false });

afterAll(async () => {
  await sql.end();
});

describe("GET /health", () => {
  it("retorna ok quando o banco está disponível", async () => {
    const res = await app.request("/health");

    expect(res.status).toBe(200);
    const body = healthResponseSchema.parse(await res.json());
    expect(body.status).toBe("ok");
    expect(body.db).toBe("up");
  });

  it("retorna 503 quando o banco está indisponível", async () => {
    const brokenDb = {
      execute: () => Promise.reject(new Error("connection refused")),
    } as unknown as Database;
    const brokenApp = createApp({ db: brokenDb, corsOrigin: "*", logRequests: false });

    const res = await brokenApp.request("/health");

    expect(res.status).toBe(503);
    const body = healthResponseSchema.parse(await res.json());
    expect(body).toMatchObject({ status: "degraded", db: "down" });
  });
});

describe("rotas desconhecidas", () => {
  it("retorna 404 em JSON", async () => {
    const res = await app.request("/nao-existe");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "NOT_FOUND", message: "Não encontrado." },
    });
  });
});
