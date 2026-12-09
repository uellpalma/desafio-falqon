import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, apiFetch, apiSend, isApiError } from "./api";
import { getErrorMessage } from "./error-messages";

function mockFetch(status: number, body?: unknown) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

const conflictBody = {
  error: {
    code: "RESERVATION_CONFLICT",
    message: "Este recurso já está reservado nesse horário.",
    details: { startAt: "2027-03-11T13:00:00.000Z", endAt: "2027-03-11T14:00:00.000Z" },
  },
};

describe("apiFetch", () => {
  it("envia JSON com credenciais e valida a resposta com o schema", async () => {
    const fetchMock = mockFetch(200, { ok: true });

    const data = await apiFetch("/coisas", z.object({ ok: z.boolean() }), {
      method: "POST",
      json: { nome: "x" },
    });

    expect(data).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/coisas$/);
    expect(init).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      body: JSON.stringify({ nome: "x" }),
      headers: { "Content-Type": "application/json" },
    });
  });

  it("manda Content-Type JSON mesmo sem corpo (o csrf() da API exige)", async () => {
    const fetchMock = mockFetch(200, {});

    await apiFetch("/x/cancel", z.object({}), { method: "POST" });

    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "Content-Type": "application/json",
    });
  });

  it("lança ApiError com código e detalhes da API", async () => {
    mockFetch(409, conflictBody);

    const error = await apiFetch("/reservations", z.unknown()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: "RESERVATION_CONFLICT",
      message: "Este recurso já está reservado nesse horário.",
      details: conflictBody.error.details,
    });
    expect(isApiError(error, "RESERVATION_CONFLICT")).toBe(true);
    expect(isApiError(error, "RESERVATION_IN_PAST")).toBe(false);
  });

  it("ApiError sem código quando o corpo não segue o formato padrão", async () => {
    mockFetch(502, { message: "bad gateway" });

    const error = await apiFetch("/x", z.unknown()).catch((e: unknown) => e);

    expect(isApiError(error)).toBe(true);
    expect((error as ApiError).code).toBeUndefined();
    expect(getErrorMessage(error)).toBe("Erro inesperado no servidor. Tente novamente.");
  });

  it("aceita status listados em acceptStatus", async () => {
    mockFetch(503, { status: "degraded" });

    const data = await apiFetch("/health", z.object({ status: z.string() }), {
      acceptStatus: [503],
    });

    expect(data.status).toBe("degraded");
  });
});

describe("apiSend", () => {
  it("aceita 204 sem corpo", async () => {
    mockFetch(204);

    await expect(apiSend("/x", { method: "DELETE" })).resolves.toBeUndefined();
  });
});

describe("getErrorMessage", () => {
  it("acrescenta o intervalo ocupado no conflito, no fuso do local", () => {
    const error = new ApiError(409, conflictBody);

    expect(getErrorMessage(error, { timeZone: "America/Sao_Paulo" })).toBe(
      "Este recurso já está reservado nesse horário (ocupado das 10:00 às 11:00).",
    );
    expect(getErrorMessage(error)).toBe("Este recurso já está reservado nesse horário.");
  });

  it("usa a mensagem em português pelo código, não a da API", () => {
    const error = new ApiError(422, {
      error: { code: "RESERVATION_IN_PAST", message: "qualquer texto" },
    });

    expect(getErrorMessage(error)).toBe("Esse horário já passou. Escolha um horário futuro.");
  });

  it("falha de rede vira mensagem de conexão", () => {
    expect(getErrorMessage(new TypeError("Failed to fetch"))).toBe(
      "Não foi possível conectar à API.",
    );
  });
});
