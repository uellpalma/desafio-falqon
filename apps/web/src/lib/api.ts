import type { z } from "zod";

const API_URL = import.meta.env.VITE_API_URL ?? "/api";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(`API respondeu ${status}`);
    this.name = "ApiError";
  }
}

/**
 * fetch tipado: valida a resposta com um schema Zod (de @reseerve/shared).
 * Lança ApiError para respostas não-2xx (exceto as listadas em `acceptStatus`).
 */
export async function apiFetch<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  init?: RequestInit & { acceptStatus?: number[] },
): Promise<z.infer<TSchema>> {
  const { acceptStatus = [], ...requestInit } = init ?? {};
  const res = await fetch(`${API_URL}${path}`, {
    ...requestInit,
    headers: { "Content-Type": "application/json", ...requestInit.headers },
  });

  const body: unknown = await res.json().catch(() => null);

  if (!res.ok && !acceptStatus.includes(res.status)) {
    throw new ApiError(res.status, body);
  }

  return schema.parse(body);
}
