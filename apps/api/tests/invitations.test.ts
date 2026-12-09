import {
  type Invitation,
  type InvitationCreated,
  invitationCreatedSchema,
  type User,
} from "@reseerve/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { invitations, users } from "../src/db/schema";
import { INVITE_TTL_MS } from "../src/services/invitations";
import {
  createTestApp,
  createUser,
  db,
  type ErrorBody,
  fixedClock,
  loginAs,
  NOW,
  type TestApi,
  useTestDatabase,
} from "./helpers";

useTestDatabase();

const PASSWORD = "senha-da-bia-1";

async function invite(
  api: TestApi,
  cookie: string,
  body: { email: string; name: string; role: "admin" | "member" } = {
    email: "bia@empresa.com",
    name: "Bia",
    role: "member",
  },
) {
  const res = await api.post<InvitationCreated>("/invitations", body, cookie);
  expect(res.status).toBe(201);
  return res.body;
}

describe("convite e aceite (AC-04)", () => {
  it("admin convida, convidado vê o convite e cria a conta já logado", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");

    const created = await invite(api, admin.cookie);
    expect(invitationCreatedSchema.parse(created)).toMatchObject({
      email: "bia@empresa.com",
      name: "Bia",
      role: "member",
      status: "pending",
      expiresAt: new Date(new Date(NOW).getTime() + INVITE_TTL_MS).toISOString(),
    });
    expect(created.token.length).toBeGreaterThanOrEqual(40);

    const list = await api.get<Invitation[]>("/invitations", admin.cookie);
    expect(list.body.map((i) => i.email)).toEqual(["bia@empresa.com"]);
    expect(list.body[0]).not.toHaveProperty("token");

    const preview = await api.get(`/invitations/accept/${created.token}`);
    expect(preview.status).toBe(200);
    expect(preview.body).toEqual({ email: "bia@empresa.com", name: "Bia" });

    const accepted = await api.post<User>(`/invitations/accept/${created.token}`, {
      password: PASSWORD,
    });
    expect(accepted.status).toBe(201);
    expect(accepted.body).toMatchObject({ email: "bia@empresa.com", name: "Bia", role: "member" });
    expect(accepted.cookie).toBeDefined();

    const me = await api.get<User>("/auth/me", accepted.cookie);
    expect(me.body.email).toBe("bia@empresa.com");

    const login = await api.post("/auth/login", { email: "bia@empresa.com", password: PASSWORD });
    expect(login.status).toBe(200);

    expect((await api.get<Invitation[]>("/invitations", admin.cookie)).body).toEqual([]);
  });

  it("guarda só o hash do token", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie);

    const [row] = await db.select().from(invitations).where(eq(invitations.id, created.id));

    expect(row?.tokenHash).not.toBe(created.token);
    expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("convite com papel admin cria um admin", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie, {
      email: "caio@empresa.com",
      name: "Caio",
      role: "admin",
    });

    const accepted = await api.post<User>(`/invitations/accept/${created.token}`, {
      password: PASSWORD,
    });

    expect(accepted.body.role).toBe("admin");
  });

  it("normaliza o e-mail do convite (EC-12)", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");

    const created = await invite(api, admin.cookie, {
      email: "  Bia@Empresa.COM ",
      name: "Bia",
      role: "member",
    });

    expect(created.email).toBe("bia@empresa.com");
  });

  it("exige senha de 8+ caracteres", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie);

    const res = await api.post<ErrorBody>(`/invitations/accept/${created.token}`, {
      password: "curta",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("convite inválido (AC-05)", () => {
  async function expectInvalid(api: TestApi, token: string) {
    const preview = await api.get<ErrorBody>(`/invitations/accept/${token}`);
    const accept = await api.post<ErrorBody>(`/invitations/accept/${token}`, {
      password: PASSWORD,
    });
    for (const res of [preview, accept]) {
      expect(res.status).toBe(410);
      expect(res.body.error.code).toBe("INVITE_INVALID");
    }
  }

  it("token já usado", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie);
    await api.post(`/invitations/accept/${created.token}`, { password: PASSWORD });

    await expectInvalid(api, created.token);
  });

  it("token expirado após 7 dias, e o convite aparece como expirado na lista", async () => {
    const clock = fixedClock();
    const api = createTestApp(clock);
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie);

    clock.advance(INVITE_TTL_MS);

    await expectInvalid(api, created.token);
    // A sessão do admin também dura 7 dias: entra de novo para ver a lista.
    const again = await loginAs(api, "admin");
    const list = await api.get<Invitation[]>("/invitations", again.cookie);
    expect(list.body[0]?.status).toBe("expired");
  });

  it("token revogado", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie);

    const revoke = await api.del(`/invitations/${created.id}`, admin.cookie);
    expect(revoke.status).toBe(204);

    await expectInvalid(api, created.token);
    expect((await api.get<Invitation[]>("/invitations", admin.cookie)).body).toEqual([]);
  });

  it("token inexistente", async () => {
    await expectInvalid(createTestApp(), "token-que-nao-existe");
  });

  it("reenviar gera novo token e invalida o anterior, sem duplicar o pendente (EC-10)", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const first = await invite(api, admin.cookie);

    const resent = await api.post<InvitationCreated>(
      `/invitations/${first.id}/resend`,
      undefined,
      admin.cookie,
    );

    expect(resent.status).toBe(201);
    expect(resent.body.token).not.toBe(first.token);
    await expectInvalid(api, first.token);
    expect((await api.get(`/invitations/accept/${resent.body.token}`)).status).toBe(200);
    const list = await api.get<Invitation[]>("/invitations", admin.cookie);
    expect(list.body.map((i) => i.id)).toEqual([resent.body.id]);
  });

  it("convidar de novo o mesmo e-mail substitui o convite aberto", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const first = await invite(api, admin.cookie);

    const second = await invite(api, admin.cookie);

    await expectInvalid(api, first.token);
    const list = await api.get<Invitation[]>("/invitations", admin.cookie);
    expect(list.body.map((i) => i.id)).toEqual([second.id]);
  });

  it("convidar um e-mail que já tem conta → 409 EMAIL_ALREADY_REGISTERED", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    await createUser({ email: "ana@empresa.com" });

    const res = await api.post<ErrorBody>(
      "/invitations",
      { email: "ana@empresa.com", name: "Ana", role: "member" },
      admin.cookie,
    );

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("aceitar quando a conta foi criada por outro caminho → 409 (EC-11)", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie);
    await createUser({ email: "bia@empresa.com" });

    const res = await api.post<ErrorBody>(`/invitations/accept/${created.token}`, {
      password: PASSWORD,
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("dois aceites simultâneos do mesmo token criam uma única conta", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const created = await invite(api, admin.cookie);

    const results = await Promise.all(
      [1, 2].map(() => api.post(`/invitations/accept/${created.token}`, { password: PASSWORD })),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 410]);
    const rows = await db.select().from(users).where(eq(users.email, "bia@empresa.com"));
    expect(rows).toHaveLength(1);
  });

  it("revogar ou reenviar convite inexistente → 404", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const id = "00000000-0000-4000-8000-000000000000";

    expect((await api.del(`/invitations/${id}`, admin.cookie)).status).toBe(404);
    expect((await api.post(`/invitations/${id}/resend`, undefined, admin.cookie)).status).toBe(404);
  });
});
