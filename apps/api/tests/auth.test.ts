import { userSchema } from "@reseerve/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { sessions } from "../src/db/schema";
import { SESSION_TTL_MS } from "../src/lib/session";
import { hashToken } from "../src/lib/tokens";
import {
  CORS_ORIGIN,
  createTestApp,
  createUser,
  db,
  type ErrorBody,
  fixedClock,
  loginAs,
  TEST_PASSWORD,
  useTestDatabase,
} from "./helpers";

useTestDatabase();

const DAY_MS = 24 * 60 * 60 * 1000;

describe("POST /auth/login", () => {
  it("faz login e retorna o usuário com cookie de sessão httpOnly (AC-01)", async () => {
    const api = createTestApp();
    const user = await createUser({ email: "ana@empresa.com", role: "member" });

    const res = await api.post("/auth/login", {
      email: "ana@empresa.com",
      password: TEST_PASSWORD,
    });

    expect(res.status).toBe(200);
    expect(userSchema.parse(res.body)).toEqual(user);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^reseerve_session=/);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");

    const me = await api.get("/auth/me", res.cookie);
    expect(me.status).toBe(200);
    expect(me.body).toEqual(user);
  });

  it("normaliza o e-mail com espaços e maiúsculas (EC-12)", async () => {
    const api = createTestApp();
    await createUser({ email: "ana@empresa.com" });

    const res = await api.post("/auth/login", {
      email: "  ANA@Empresa.com ",
      password: TEST_PASSWORD,
    });

    expect(res.status).toBe(200);
  });

  it("rejeita senha errada e e-mail inexistente com a mesma resposta (AC-02)", async () => {
    const api = createTestApp();
    await createUser({ email: "ana@empresa.com" });

    const wrongPassword = await api.post("/auth/login", {
      email: "ana@empresa.com",
      password: "senha-errada",
    });
    const unknownEmail = await api.post("/auth/login", {
      email: "ninguem@empresa.com",
      password: TEST_PASSWORD,
    });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.cookie).toBeUndefined();
    }
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect((wrongPassword.body as ErrorBody).error.code).toBe("INVALID_CREDENTIALS");
  });

  it("valida a forma do corpo com 400 VALIDATION_ERROR", async () => {
    const api = createTestApp();

    const res = await api.post<ErrorBody>("/auth/login", { email: "não-é-email", password: "" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("sessão", () => {
  it("guarda só o hash do token no banco", async () => {
    const api = createTestApp();
    const { user, cookie } = await loginAs(api);
    const token = cookie.split("=")[1] ?? "";

    const rows = await db.select().from(sessions).where(eq(sessions.userId, user.id));

    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(hashToken(token));
    expect(rows[0]?.id).not.toBe(token);
  });

  it("expira após 7 dias sem uso (EC-13)", async () => {
    const clock = fixedClock();
    const api = createTestApp(clock);
    const { cookie } = await loginAs(api);

    clock.advance(SESSION_TTL_MS);
    const res = await api.get<ErrorBody>("/auth/me", cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(await db.select().from(sessions)).toHaveLength(0);
  });

  it("renova a validade quando passa da metade (sessão deslizante)", async () => {
    const clock = fixedClock();
    const api = createTestApp(clock);
    const { cookie } = await loginAs(api);

    clock.advance(2 * DAY_MS);
    const early = await api.get("/auth/me", cookie);
    expect(early.status).toBe(200);
    expect(early.cookie).toBeUndefined();

    clock.advance(2 * DAY_MS); // 4 dias: falta menos da metade
    const renewed = await api.get("/auth/me", cookie);
    expect(renewed.status).toBe(200);
    expect(renewed.cookie).toBe(cookie);

    clock.advance(5 * DAY_MS); // 9 dias desde o login, 5 desde a renovação
    expect((await api.get("/auth/me", cookie)).status).toBe(200);
  });

  it("logout encerra a sessão (EC-13)", async () => {
    const api = createTestApp();
    const { cookie } = await loginAs(api);

    const logout = await api.post("/auth/logout", undefined, cookie);
    expect(logout.status).toBe(204);
    expect(logout.headers.get("set-cookie")).toMatch(/reseerve_session=;/);

    const me = await api.get<ErrorBody>("/auth/me", cookie);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("rotas protegidas (AC-03)", () => {
  it.each([
    ["GET", "/auth/me"],
    ["GET", "/locations"],
    ["GET", "/resources"],
    ["GET", "/reservations/me"],
    ["POST", "/reservations"],
    ["GET", "/invitations"],
  ])("%s %s sem sessão → 401", async (method, path) => {
    const api = createTestApp();

    const res = await api.request<ErrorBody>(method, path, {
      body: method === "GET" ? undefined : {},
    });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("cookie com token desconhecido → 401", async () => {
    const api = createTestApp();

    const res = await api.get("/auth/me", "reseerve_session=token-inventado");

    expect(res.status).toBe(401);
  });

  it.each([
    ["POST", "/locations"],
    ["POST", "/resources"],
    ["GET", "/invitations"],
    ["POST", "/invitations"],
    ["GET", "/reservations"],
  ])("member em %s %s → 403", async (method, path) => {
    const api = createTestApp();
    const { cookie } = await loginAs(api, "member");

    const res = await api.request<ErrorBody>(method, path, {
      body: method === "GET" ? undefined : {},
      cookie,
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("admin acessa rotas de gestão", async () => {
    const api = createTestApp();
    const { cookie } = await loginAs(api, "admin");

    expect((await api.get("/invitations", cookie)).status).toBe(200);
    expect((await api.get("/reservations", cookie)).status).toBe(200);
  });
});

describe("CSRF (EC-14)", () => {
  it("bloqueia POST de formulário vindo de outra origem", async () => {
    const api = createTestApp();
    await createUser({ email: "ana@empresa.com" });

    const res = await api.request<ErrorBody>("POST", "/auth/login", {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: "https://site-malicioso.example",
      },
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("aceita a origem configurada", async () => {
    const api = createTestApp();
    await createUser({ email: "ana@empresa.com" });

    const res = await api.request("POST", "/auth/login", {
      body: { email: "ana@empresa.com", password: TEST_PASSWORD },
      headers: { Origin: CORS_ORIGIN },
    });

    expect(res.status).toBe(200);
  });
});
