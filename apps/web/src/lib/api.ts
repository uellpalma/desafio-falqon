import { type ErrorCode, errorResponseSchema } from "@reseerve/shared";
import type { z } from "zod";

const API_URL = import.meta.env.VITE_API_URL ?? "/api";

export class ApiError extends Error {
  /** Código estável da API (`{ error: { code } }`), quando a resposta segue o formato padrão. */
  public readonly code: ErrorCode | undefined;
  public readonly details: unknown;

  constructor(
    public readonly status: number,
    public readonly body: unknown,
  ) {
    const parsed = errorResponseSchema.safeParse(body);
    super(parsed.success ? parsed.data.error.message : `API respondeu ${status}`);
    this.name = "ApiError";
    this.code = parsed.success ? parsed.data.error.code : undefined;
    this.details = parsed.success ? parsed.data.error.details : undefined;
  }
}

type RequestOptions = Omit<RequestInit, "body"> & {
  acceptStatus?: number[];
  /** Corpo serializado como JSON. */
  json?: unknown;
};

async function request(path: string, init?: RequestOptions) {
  const { acceptStatus = [], json, ...requestInit } = init ?? {};
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "same-origin",
    ...requestInit,
    // Sempre JSON: além de ser o contrato, o middleware csrf() da API só deixa passar
    // requisições mutáveis com Content-Type de formulário quando vêm da mesma origem.
    headers: { "Content-Type": "application/json", ...requestInit.headers },
    body: json === undefined ? undefined : JSON.stringify(json),
  });

  const body: unknown = res.status === 204 ? null : await res.json().catch(() => null);

  if (!res.ok && !acceptStatus.includes(res.status)) {
    throw new ApiError(res.status, body);
  }
  return body;
}

/**
 * fetch tipado: valida a resposta com um schema Zod (de @reseerve/shared).
 * Lança ApiError para respostas não-2xx (exceto as listadas em `acceptStatus`).
 */
export async function apiFetch<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  init?: RequestOptions,
): Promise<z.infer<TSchema>> {
  return schema.parse(await request(path, init));
}

/** Para respostas sem corpo relevante (ex.: 204). */
export async function apiSend(path: string, init?: RequestOptions): Promise<void> {
  await request(path, init);
}

export function isApiError(error: unknown, code?: ErrorCode): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}
