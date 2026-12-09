import type { LocationInput, ResourceInput, Role } from "@reseerve/shared";
import { sql as dsql } from "drizzle-orm";
import { afterAll, beforeEach } from "vitest";
import { createApp } from "../src/app";
import { db, sql } from "../src/db/client";
import { locations, reservations, resources, users } from "../src/db/schema";
import { hashPassword } from "../src/lib/password";
import { SESSION_COOKIE } from "../src/lib/session";
import type { Clock } from "../src/types";

export { db };

export const CORS_ORIGIN = "http://localhost:5173";

/** "Agora" padrão das suítes: quarta-feira, 10/03/2027, 14:07 em São Paulo. */
export const NOW = "2027-03-10T14:07:00-03:00";

export const TEST_PASSWORD = "senha-de-teste-1";

// ---------------------------------------------------------------------------------------------
// Relógio e app
// ---------------------------------------------------------------------------------------------

export type TestClock = Clock & {
  set: (instant: string | Date) => void;
  advance: (ms: number) => void;
};

/** Relógio fixo (D-03) que o teste pode mover. */
export function fixedClock(instant: string | Date = NOW): TestClock {
  let current = new Date(instant);
  const clock = (() => new Date(current)) as TestClock;
  clock.set = (next) => {
    current = new Date(next);
  };
  clock.advance = (ms) => {
    current = new Date(current.getTime() + ms);
  };
  return clock;
}

export type TestResponse<T = unknown> = {
  status: number;
  body: T;
  headers: Headers;
  /** `nome=valor` do Set-Cookie de sessão, se houver. */
  cookie?: string;
};

export function createTestApp(clock: TestClock = fixedClock()) {
  const app = createApp({ db, corsOrigin: CORS_ORIGIN, logRequests: false, clock });

  async function request<T = unknown>(
    method: string,
    path: string,
    options: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
  ): Promise<TestResponse<T>> {
    const res = await app.request(path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(options.cookie ? { Cookie: options.cookie } : {}),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await res.text();
    const setCookie = res.headers.get("set-cookie") ?? undefined;
    return {
      status: res.status,
      body: (text ? JSON.parse(text) : null) as T,
      headers: res.headers,
      cookie: setCookie?.startsWith(`${SESSION_COOKIE}=`) ? setCookie.split(";")[0] : undefined,
    };
  }

  return {
    app,
    clock,
    request,
    get: <T = unknown>(path: string, cookie?: string) => request<T>("GET", path, { cookie }),
    post: <T = unknown>(path: string, body?: unknown, cookie?: string) =>
      request<T>("POST", path, { body, cookie }),
    put: <T = unknown>(path: string, body?: unknown, cookie?: string) =>
      request<T>("PUT", path, { body, cookie }),
    patch: <T = unknown>(path: string, body?: unknown, cookie?: string) =>
      request<T>("PATCH", path, { body, cookie }),
    del: <T = unknown>(path: string, cookie?: string) => request<T>("DELETE", path, { cookie }),
  };
}

export type TestApi = ReturnType<typeof createTestApp>;

// ---------------------------------------------------------------------------------------------
// Banco
// ---------------------------------------------------------------------------------------------

export async function truncate() {
  // TRUNCATE não dispara o trigger de último admin (que é por linha).
  await db.execute(
    dsql`truncate table reservations, resources, locations, invitations, sessions, users cascade`,
  );
}

/** Banco limpo antes de cada teste e conexão encerrada no fim do arquivo. */
export function useTestDatabase() {
  beforeEach(truncate);
  afterAll(async () => {
    await truncate();
    await sql.end();
  });
}

// ---------------------------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------------------------

let passwordHash: Promise<string> | undefined;
let sequence = 0;
const nextId = () => ++sequence;

export async function createUser(
  overrides: Partial<{ name: string; email: string; role: Role }> = {},
) {
  passwordHash ??= hashPassword(TEST_PASSWORD);
  const n = nextId();
  const [user] = await db
    .insert(users)
    .values({
      name: overrides.name ?? `Pessoa ${n}`,
      email: overrides.email ?? `pessoa${n}@teste.local`,
      role: overrides.role ?? "member",
      passwordHash: await passwordHash,
    })
    .returning({ id: users.id, name: users.name, email: users.email, role: users.role });
  if (!user) throw new Error("Falha ao criar usuário de teste");
  return user;
}

/** Cria um usuário com o papel e faz login pela API. Devolve o usuário e o cookie de sessão. */
export async function loginAs(
  api: TestApi,
  role: Role = "member",
  overrides: Partial<{ name: string; email: string }> = {},
) {
  const user = await createUser({ ...overrides, role });
  const res = await api.post("/auth/login", { email: user.email, password: TEST_PASSWORD });
  if (res.status !== 200 || !res.cookie) throw new Error(`Login falhou: ${res.status}`);
  return { user, cookie: res.cookie };
}

export const spOffice: LocationInput = {
  name: "Escritório SP",
  timezone: "America/Sao_Paulo",
  businessDays: [1, 2, 3, 4, 5],
  opensAt: "08:00",
  closesAt: "18:00",
};

export async function createLocation(overrides: Partial<LocationInput> = {}) {
  const [row] = await db
    .insert(locations)
    .values({ ...spOffice, ...overrides })
    .returning();
  if (!row) throw new Error("Falha ao criar local de teste");
  return row;
}

export async function createResource(
  locationId: string,
  overrides: Partial<Omit<ResourceInput, "locationId">> & { isActive?: boolean } = {},
) {
  const [row] = await db
    .insert(resources)
    .values({
      locationId,
      type: "room",
      name: `Sala ${nextId()}`,
      ...overrides,
    })
    .returning();
  if (!row) throw new Error("Falha ao criar recurso de teste");
  return row;
}

/**
 * Insere uma reserva direto no banco, sem passar pelas regras: serve para montar cenários com
 * reservas no passado ou fora do expediente.
 */
export async function insertReservation(data: {
  resourceId: string;
  userId: string;
  startAt: string;
  endAt: string;
  status?: "confirmed" | "cancelled";
  title?: string;
}) {
  const [row] = await db
    .insert(reservations)
    .values({
      ...data,
      startAt: new Date(data.startAt),
      endAt: new Date(data.endAt),
      cancelledAt: data.status === "cancelled" ? new Date(data.startAt) : null,
    })
    .returning();
  if (!row) throw new Error("Falha ao criar reserva de teste");
  return row;
}

/** Corpo de reserva em horário de São Paulo: `slot("2027-03-11", "10:00", "11:00")`. */
export function slot(resourceId: string, date: string, start: string, end: string) {
  return {
    resourceId,
    startAt: `${date}T${start}:00-03:00`,
    endAt: `${date}T${end}:00-03:00`,
  };
}

export type ErrorBody = { error: { code: string; message: string; details?: unknown } };
