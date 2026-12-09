import {
  type Reservation,
  reservationConflictDetailsSchema,
  reservationSchema,
} from "@reseerve/shared";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { reservations } from "../src/db/schema";
import { toDomainError } from "../src/lib/errors";
import {
  createLocation,
  createResource,
  createTestApp,
  db,
  type ErrorBody,
  fixedClock,
  insertReservation,
  loginAs,
  NOW,
  slot,
  type TestApi,
  useTestDatabase,
} from "./helpers";

useTestDatabase();

// "Agora" = quarta, 10/03/2027, 14:07 em São Paulo. Amanhã = quinta 11/03; sábado = 13/03.

async function setup(api: TestApi = createTestApp()) {
  const admin = await loginAs(api, "admin", { name: "Admin" });
  const ana = await loginAs(api, "member", { name: "Ana" });
  const bruno = await loginAs(api, "member", { name: "Bruno" });
  const location = await createLocation();
  const ipe = await createResource(location.id, { name: "Ipê" });
  const jatoba = await createResource(location.id, { name: "Jatobá" });
  return { api, admin, ana, bruno, location, ipe, jatoba };
}

async function book(api: TestApi, cookie: string, body: object) {
  const res = await api.post<Reservation>("/reservations", body, cookie);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

function expectError(res: { status: number; body: unknown }, status: number, code: string) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect((res.body as ErrorBody).error.code).toBe(code);
}

describe("criar reserva — caminho feliz", () => {
  it("cria reserva válida com recurso, local e dono aninhados (AC-09)", async () => {
    const { api, ana, ipe, location } = await setup();

    const res = await api.post<Reservation>(
      "/reservations",
      { ...slot(ipe.id, "2027-03-11", "10:00", "11:00"), title: "  Planejamento  " },
      ana.cookie,
    );

    expect(res.status).toBe(201);
    expect(reservationSchema.parse(res.body)).toMatchObject({
      title: "Planejamento",
      startAt: "2027-03-11T13:00:00.000Z",
      endAt: "2027-03-11T14:00:00.000Z",
      status: "confirmed",
      cancelledAt: null,
      resource: { id: ipe.id, name: "Ipê", type: "room", isActive: true },
      location: { id: location.id, name: "Escritório SP", timezone: "America/Sao_Paulo" },
      user: { id: ana.user.id, name: "Ana" },
    });
  });

  it("aceita reservas encadeadas, antes e depois (AC-10)", async () => {
    const { api, ana, bruno, ipe } = await setup();
    await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

    await book(api, bruno.cookie, slot(ipe.id, "2027-03-11", "11:00", "12:00"));
    await book(api, bruno.cookie, slot(ipe.id, "2027-03-11", "09:00", "10:00"));
  });

  it("aceita qualquer antecedência e o expediente inteiro (AC-11)", async () => {
    const { api, ana, ipe } = await setup();

    await book(api, ana.cookie, slot(ipe.id, "2029-03-12", "08:00", "18:00"));
  });

  it("aceita o mesmo horário em recursos diferentes", async () => {
    const { api, ana, ipe, jatoba } = await setup();

    await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));
    await book(api, ana.cookie, slot(jatoba.id, "2027-03-11", "10:00", "11:00"));
  });
});

describe("RN-01 — passado", () => {
  it.each([
    ["hoje, poucos minutos atrás", "2027-03-10", "13:45", "14:00"],
    ["ontem", "2027-03-09", "10:00", "11:00"],
    ["em andamento: começou e ainda não terminou (EC-01)", "2027-03-10", "14:00", "15:00"],
  ])("rejeita %s com 422 RESERVATION_IN_PAST (AC-12)", async (_label, date, start, end) => {
    const { api, ana, ipe } = await setup();

    const res = await api.post("/reservations", slot(ipe.id, date, start, end), ana.cookie);

    expectError(res, 422, "RESERVATION_IN_PAST");
    expect(await db.select().from(reservations)).toHaveLength(0);
  });

  it("usa o relógio do servidor: o próximo slot do dia é aceito", async () => {
    const { api, ana, ipe } = await setup();

    await book(api, ana.cookie, slot(ipe.id, "2027-03-10", "14:15", "15:00"));
  });

  it("aceita início exatamente igual a agora (AC-13)", async () => {
    const clock = fixedClock("2027-03-10T14:15:00-03:00");
    const { api, ana, ipe } = await setup(createTestApp(clock));

    await book(api, ana.cookie, slot(ipe.id, "2027-03-10", "14:15", "15:00"));

    clock.advance(1);
    const res = await api.post(
      "/reservations",
      slot(ipe.id, "2027-03-10", "14:15", "14:30"),
      ana.cookie,
    );
    expectError(res, 422, "RESERVATION_IN_PAST");
  });

  it("passado vem antes de horário comercial na ordem das regras (D-05)", async () => {
    const { api, ana, ipe } = await setup();

    const res = await api.post(
      "/reservations",
      slot(ipe.id, "2027-03-06", "10:00", "11:00"),
      ana.cookie,
    );

    expectError(res, 422, "RESERVATION_IN_PAST");
  });
});

describe("RN-02 — conflito", () => {
  it.each([
    ["começa dentro", "10:30", "11:30"],
    ["termina dentro", "09:30", "10:30"],
    ["contida", "10:15", "10:45"],
    ["contém", "09:00", "12:00"],
    ["idêntica", "10:00", "11:00"],
  ])(
    "rejeita sobreposição quando %s, informando o intervalo ocupado (AC-14)",
    async (_label, start, end) => {
      const { api, ana, bruno, ipe } = await setup();
      await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

      const res = await api.post<ErrorBody>(
        "/reservations",
        slot(ipe.id, "2027-03-11", start, end),
        bruno.cookie,
      );

      expectError(res, 409, "RESERVATION_CONFLICT");
      expect(reservationConflictDetailsSchema.parse(res.body.error.details)).toEqual({
        startAt: "2027-03-11T13:00:00.000Z",
        endAt: "2027-03-11T14:00:00.000Z",
      });
    },
  );

  it("reserva cancelada libera o horário (AC-15)", async () => {
    const { api, ana, bruno, ipe } = await setup();
    const first = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));
    await api.post(`/reservations/${first.id}/cancel`, undefined, ana.cookie);

    await book(api, bruno.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));
  });

  it("requisições simultâneas no mesmo horário: exatamente uma vence (AC-16)", async () => {
    const { api, ana, bruno, admin, ipe } = await setup();
    const cookies = [ana.cookie, bruno.cookie, admin.cookie, ana.cookie, bruno.cookie];

    for (const day of ["2027-03-11", "2027-03-12", "2027-03-15"]) {
      const body = slot(ipe.id, day, "15:00", "16:00");
      const results = await Promise.all(cookies.map((c) => api.post("/reservations", body, c)));

      const statuses = results.map((r) => r.status).sort();
      expect(statuses).toEqual([201, 409, 409, 409, 409]);
      for (const r of results.filter((r) => r.status === 409)) {
        expect((r.body as ErrorBody).error.code).toBe("RESERVATION_CONFLICT");
      }
    }

    const confirmed = await db
      .select()
      .from(reservations)
      .where(and(eq(reservations.resourceId, ipe.id), eq(reservations.status, "confirmed")));
    expect(confirmed).toHaveLength(3);
  });

  it("a constraint do banco barra a sobreposição mesmo sem a checagem prévia (EC-15)", async () => {
    const { ana, ipe } = await setup();
    const base = { resourceId: ipe.id, userId: ana.user.id };
    await insertReservation({
      ...base,
      startAt: "2027-03-11T10:00:00-03:00",
      endAt: "2027-03-11T11:00:00-03:00",
    });

    let caught: unknown;
    try {
      await insertReservation({
        ...base,
        startAt: "2027-03-11T10:30:00-03:00",
        endAt: "2027-03-11T11:30:00-03:00",
      });
    } catch (err) {
      caught = err;
    }

    const domain = toDomainError(caught);
    expect(domain?.code).toBe("RESERVATION_CONFLICT");
    expect(domain?.status).toBe(409);
  });

  it("a constraint ignora reservas canceladas e permite encadear", async () => {
    const { ana, ipe } = await setup();
    const base = { resourceId: ipe.id, userId: ana.user.id };
    await insertReservation({
      ...base,
      startAt: "2027-03-11T10:00:00-03:00",
      endAt: "2027-03-11T11:00:00-03:00",
      status: "cancelled",
    });

    await insertReservation({
      ...base,
      startAt: "2027-03-11T10:00:00-03:00",
      endAt: "2027-03-11T11:00:00-03:00",
    });
    await insertReservation({
      ...base,
      startAt: "2027-03-11T11:00:00-03:00",
      endAt: "2027-03-11T12:00:00-03:00",
    });
  });
});

describe("RN-03 — intervalo e formato", () => {
  it.each([
    ["minuto fora do passo de 15", "2027-03-11T10:10:00-03:00", "2027-03-11T11:00:00-03:00"],
    ["segundos", "2027-03-11T10:00:30-03:00", "2027-03-11T11:00:00-03:00"],
    ["fim igual ao início", "2027-03-11T10:00:00-03:00", "2027-03-11T10:00:00-03:00"],
    ["fim antes do início", "2027-03-11T11:00:00-03:00", "2027-03-11T10:00:00-03:00"],
  ])("rejeita %s com 422 INVALID_INTERVAL (AC-17)", async (_label, startAt, endAt) => {
    const { api, ana, ipe } = await setup();

    const res = await api.post("/reservations", { resourceId: ipe.id, startAt, endAt }, ana.cookie);

    expectError(res, 422, "INVALID_INTERVAL");
  });

  it("rejeita datas sem offset com 400 VALIDATION_ERROR (EC-03)", async () => {
    const { api, ana, ipe } = await setup();

    const res = await api.post(
      "/reservations",
      { resourceId: ipe.id, startAt: "2027-03-11T10:00:00", endAt: "2027-03-11T11:00:00" },
      ana.cookie,
    );

    expectError(res, 400, "VALIDATION_ERROR");
  });

  it("aceita datas em UTC (Z) e em outros offsets", async () => {
    const { api, ana, ipe } = await setup();

    await book(api, ana.cookie, {
      resourceId: ipe.id,
      startAt: "2027-03-11T13:00:00Z",
      endAt: "2027-03-11T09:00:00-05:00",
    });
  });
});

describe("RN-04 — recurso", () => {
  it("recurso inexistente → 404 RESOURCE_NOT_FOUND (EC-08)", async () => {
    const { api, ana } = await setup();

    const res = await api.post(
      "/reservations",
      slot("00000000-0000-4000-8000-000000000000", "2027-03-11", "10:00", "11:00"),
      ana.cookie,
    );

    expectError(res, 404, "RESOURCE_NOT_FOUND");
  });
});

describe("RN-08 — horário comercial (AC-18)", () => {
  it.each([
    ["sábado", "2027-03-13", "10:00", "11:00"],
    ["domingo", "2027-03-14", "10:00", "11:00"],
    ["antes da abertura", "2027-03-11", "07:45", "09:00"],
    ["depois do fechamento", "2027-03-11", "17:00", "18:15"],
    ["totalmente fora", "2027-03-11", "19:00", "20:00"],
  ])("rejeita %s com 422 OUTSIDE_BUSINESS_HOURS", async (_label, date, start, end) => {
    const { api, ana, ipe } = await setup();

    const res = await api.post<ErrorBody>(
      "/reservations",
      slot(ipe.id, date, start, end),
      ana.cookie,
    );

    expectError(res, 422, "OUTSIDE_BUSINESS_HOURS");
    expect(res.body.error.details).toMatchObject({ opensAt: "08:00", closesAt: "18:00" });
  });

  it("rejeita reserva que atravessa a meia-noite", async () => {
    const { api, ana, ipe } = await setup();

    const res = await api.post(
      "/reservations",
      {
        resourceId: ipe.id,
        startAt: "2027-03-11T17:00:00-03:00",
        endAt: "2027-03-12T09:00:00-03:00",
      },
      ana.cookie,
    );

    expectError(res, 422, "OUTSIDE_BUSINESS_HOURS");
  });

  it("avalia no fuso do local, não em UTC", async () => {
    const { api, ana } = await setup();
    const ny = await createLocation({
      name: "Escritório NY",
      timezone: "America/New_York",
      opensAt: "09:00",
      closesAt: "17:00",
    });
    const room = await createResource(ny.id);

    // 09:00 em Nova York (EST, -05:00) = 11:00 em São Paulo.
    await book(api, ana.cookie, {
      resourceId: room.id,
      startAt: "2027-03-11T09:00:00-05:00",
      endAt: "2027-03-11T10:00:00-05:00",
    });
    // 08:00 em Nova York é antes da abertura, mesmo sendo 10:00 em São Paulo.
    const early = await api.post(
      "/reservations",
      { resourceId: room.id, startAt: "2027-03-11T13:00:00Z", endAt: "2027-03-11T14:00:00Z" },
      ana.cookie,
    );
    expectError(early, 422, "OUTSIDE_BUSINESS_HOURS");
  });
});

describe("editar reserva (AC-19)", () => {
  it("altera horário e título; a própria reserva não conta como conflito", async () => {
    const { api, ana, ipe } = await setup();
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

    const res = await api.patch<Reservation>(
      `/reservations/${r.id}`,
      {
        startAt: "2027-03-11T10:30:00-03:00",
        endAt: "2027-03-11T11:30:00-03:00",
        title: "Novo título",
      },
      ana.cookie,
    );

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      startAt: "2027-03-11T13:30:00.000Z",
      endAt: "2027-03-11T14:30:00.000Z",
      title: "Novo título",
    });
  });

  it("revalida conflito com outras reservas", async () => {
    const { api, ana, bruno, ipe, jatoba } = await setup();
    await book(api, bruno.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));
    const mine = await book(api, ana.cookie, slot(jatoba.id, "2027-03-11", "10:00", "11:00"));

    const res = await api.patch(`/reservations/${mine.id}`, { resourceId: ipe.id }, ana.cookie);

    expectError(res, 409, "RESERVATION_CONFLICT");
  });

  it("revalida passado e intervalo", async () => {
    const { api, ana, ipe } = await setup();
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

    const past = await api.patch(
      `/reservations/${r.id}`,
      { startAt: "2027-03-10T10:00:00-03:00", endAt: "2027-03-10T11:00:00-03:00" },
      ana.cookie,
    );
    expectError(past, 422, "RESERVATION_IN_PAST");

    const onlyStart = await api.patch(
      `/reservations/${r.id}`,
      { startAt: "2027-03-11T09:00:00-03:00" },
      ana.cookie,
    );
    expectError(onlyStart, 400, "VALIDATION_ERROR");
  });

  it("ao trocar para um recurso de outro local, vale o horário do novo local (EC-06)", async () => {
    const { api, ana, ipe } = await setup();
    const saturdays = await createLocation({
      name: "Coworking",
      businessDays: [1, 2, 3, 4, 5, 6],
      opensAt: "10:00",
      closesAt: "20:00",
    });
    const cowork = await createResource(saturdays.id, { name: "Cowork" });
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

    const saturdayHere = await api.patch(
      `/reservations/${r.id}`,
      { startAt: "2027-03-13T19:00:00-03:00", endAt: "2027-03-13T20:00:00-03:00" },
      ana.cookie,
    );
    expectError(saturdayHere, 422, "OUTSIDE_BUSINESS_HOURS");

    const saturdayThere = await api.patch<Reservation>(
      `/reservations/${r.id}`,
      {
        resourceId: cowork.id,
        startAt: "2027-03-13T19:00:00-03:00",
        endAt: "2027-03-13T20:00:00-03:00",
      },
      ana.cookie,
    );
    expect(saturdayThere.status).toBe(200);
    expect(saturdayThere.body.location.name).toBe("Coworking");
  });
});

describe("reservas bloqueadas (AC-20 / RN-05)", () => {
  it("reserva que já começou não pode ser editada nem cancelada, nem pelo admin", async () => {
    const clock = fixedClock();
    const { api, admin, ana, ipe } = await setup(createTestApp(clock));
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-10", "15:00", "16:00"));

    clock.set("2027-03-10T15:00:00-03:00");

    expectError(
      await api.patch(`/reservations/${r.id}`, { title: "x" }, ana.cookie),
      422,
      "RESERVATION_LOCKED",
    );
    expectError(
      await api.post(`/reservations/${r.id}/cancel`, undefined, ana.cookie),
      422,
      "RESERVATION_LOCKED",
    );
    expectError(
      await api.patch(`/reservations/${r.id}`, { title: "x" }, admin.cookie),
      422,
      "RESERVATION_LOCKED",
    );
    expectError(
      await api.post(`/reservations/${r.id}/cancel`, undefined, admin.cookie),
      422,
      "RESERVATION_LOCKED",
    );
  });

  it("reserva encerrada não pode ser editada", async () => {
    const { api, ana, ipe } = await setup();
    const past = await insertReservation({
      resourceId: ipe.id,
      userId: ana.user.id,
      startAt: "2027-03-09T10:00:00-03:00",
      endAt: "2027-03-09T11:00:00-03:00",
    });

    const res = await api.patch(`/reservations/${past.id}`, { title: "x" }, ana.cookie);

    expectError(res, 422, "RESERVATION_LOCKED");
  });

  it("reserva cancelada não pode ser editada (EC-07)", async () => {
    const { api, ana, ipe } = await setup();
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));
    await api.post(`/reservations/${r.id}/cancel`, undefined, ana.cookie);

    const res = await api.patch(`/reservations/${r.id}`, { title: "x" }, ana.cookie);

    expectError(res, 422, "RESERVATION_LOCKED");
  });
});

describe("cancelar (AC-21)", () => {
  it("cancela e é idempotente, sem alterar cancelledAt", async () => {
    const clock = fixedClock();
    const { api, ana, ipe } = await setup(createTestApp(clock));
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

    const first = await api.post<Reservation>(
      `/reservations/${r.id}/cancel`,
      undefined,
      ana.cookie,
    );
    expect(first.status).toBe(200);
    expect(first.body.status).toBe("cancelled");
    expect(first.body.cancelledAt).toBe(new Date(NOW).toISOString());

    clock.advance(60 * 60 * 1000);
    const second = await api.post<Reservation>(
      `/reservations/${r.id}/cancel`,
      undefined,
      ana.cookie,
    );
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });

  it("reserva inexistente → 404 RESERVATION_NOT_FOUND", async () => {
    const { api, ana } = await setup();
    const id = "00000000-0000-4000-8000-000000000000";

    expectError(
      await api.post(`/reservations/${id}/cancel`, undefined, ana.cookie),
      404,
      "RESERVATION_NOT_FOUND",
    );
    expectError(
      await api.patch(`/reservations/${id}`, { title: "x" }, ana.cookie),
      404,
      "RESERVATION_NOT_FOUND",
    );
  });
});

describe("propriedade (AC-22 / RN-06)", () => {
  it("colaborador não edita nem cancela reserva alheia", async () => {
    const { api, ana, bruno, ipe } = await setup();
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

    expectError(
      await api.patch(`/reservations/${r.id}`, { title: "x" }, bruno.cookie),
      403,
      "FORBIDDEN",
    );
    expectError(
      await api.post(`/reservations/${r.id}/cancel`, undefined, bruno.cookie),
      403,
      "FORBIDDEN",
    );

    await api.post(`/reservations/${r.id}/cancel`, undefined, ana.cookie);
    expectError(
      await api.post(`/reservations/${r.id}/cancel`, undefined, bruno.cookie),
      403,
      "FORBIDDEN",
    );
  });

  it("admin edita e cancela reservas alheias, mas segue as regras", async () => {
    const { api, admin, ana, ipe } = await setup();
    const r = await book(api, ana.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));

    const toPast = await api.patch(
      `/reservations/${r.id}`,
      { startAt: "2027-03-10T10:00:00-03:00", endAt: "2027-03-10T11:00:00-03:00" },
      admin.cookie,
    );
    expectError(toPast, 422, "RESERVATION_IN_PAST");

    const moved = await api.patch<Reservation>(
      `/reservations/${r.id}`,
      { startAt: "2027-03-11T09:00:00-03:00", endAt: "2027-03-11T10:00:00-03:00" },
      admin.cookie,
    );
    expect(moved.status).toBe(200);
    expect(moved.body.user.id).toBe(ana.user.id);

    const cancelled = await api.post<Reservation>(
      `/reservations/${r.id}/cancel`,
      undefined,
      admin.cookie,
    );
    expect(cancelled.body.status).toBe("cancelled");
  });
});

describe("listagens (AC-23)", () => {
  async function seed() {
    const ctx = await setup();
    const { api, ana, bruno, ipe, jatoba } = ctx;
    const base = { userId: ana.user.id };
    const pastOld = await insertReservation({
      ...base,
      resourceId: ipe.id,
      startAt: "2027-03-01T10:00:00-03:00",
      endAt: "2027-03-01T11:00:00-03:00",
    });
    const pastRecent = await insertReservation({
      ...base,
      resourceId: ipe.id,
      startAt: "2027-03-09T10:00:00-03:00",
      endAt: "2027-03-09T11:00:00-03:00",
    });
    const ongoing = await insertReservation({
      ...base,
      resourceId: jatoba.id,
      startAt: "2027-03-10T14:00:00-03:00",
      endAt: "2027-03-10T15:00:00-03:00",
    });
    const later = await book(api, ana.cookie, slot(ipe.id, "2027-03-12", "10:00", "11:00"));
    const sooner = await book(api, ana.cookie, slot(jatoba.id, "2027-03-11", "10:00", "11:00"));
    await api.post(`/reservations/${sooner.id}/cancel`, undefined, ana.cookie);
    const brunos = await book(api, bruno.cookie, slot(ipe.id, "2027-03-11", "10:00", "11:00"));
    return { ...ctx, pastOld, pastRecent, ongoing, later, sooner, brunos };
  }

  it("minhas próximas: ainda não terminaram, em ordem crescente, com canceladas", async () => {
    const { api, ana, ongoing, sooner, later } = await seed();

    const res = await api.get<Reservation[]>("/reservations/me?scope=upcoming", ana.cookie);

    expect(res.body.map((r) => r.id)).toEqual([ongoing.id, sooner.id, later.id]);
    expect(res.body.map((r) => r.status)).toEqual(["confirmed", "cancelled", "confirmed"]);
    expect((await api.get<Reservation[]>("/reservations/me", ana.cookie)).body).toEqual(res.body);
  });

  it("minhas passadas: já terminaram, em ordem decrescente", async () => {
    const { api, ana, pastOld, pastRecent } = await seed();

    const res = await api.get<Reservation[]>("/reservations/me?scope=past", ana.cookie);

    expect(res.body.map((r) => r.id)).toEqual([pastRecent.id, pastOld.id]);
  });

  it("cada colaborador vê só as suas", async () => {
    const { api, bruno, brunos } = await seed();

    const res = await api.get<Reservation[]>("/reservations/me", bruno.cookie);

    expect(res.body.map((r) => r.id)).toEqual([brunos.id]);
  });

  it("admin lista todas e filtra por usuário, recurso, local e período", async () => {
    const { api, admin, bruno, ipe, location, brunos, later, pastRecent, sooner } = await seed();
    const ids = async (query: string) =>
      (await api.get<Reservation[]>(`/reservations${query}`, admin.cookie)).body
        .map((r) => r.id)
        .sort();

    expect(await ids("")).toHaveLength(6);
    expect(await ids(`?userId=${bruno.user.id}`)).toEqual([brunos.id]);
    expect(await ids(`?resourceId=${ipe.id}&from=2027-03-10T00:00:00-03:00`)).toEqual(
      [brunos.id, later.id].sort(),
    );
    expect(await ids(`?locationId=${location.id}`)).toHaveLength(6);
    expect(await ids("?from=2027-03-09T00:00:00-03:00&to=2027-03-09T23:59:00-03:00")).toEqual([
      pastRecent.id,
    ]);
    expect(await ids("?from=2027-03-11T00:00:00-03:00&to=2027-03-11T23:59:00-03:00")).toEqual(
      [brunos.id, sooner.id].sort(),
    );

    const otherLocation = await createLocation({ name: "Outro" });
    expect(await ids(`?locationId=${otherLocation.id}`)).toEqual([]);
  });
});
