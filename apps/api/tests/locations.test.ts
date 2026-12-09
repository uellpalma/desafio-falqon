import {
  type Location,
  type LocationInput,
  type LocationUpdateResponse,
  locationSchema,
  type Reservation,
} from "@reseerve/shared";
import { describe, expect, it } from "vitest";
import {
  createLocation,
  createResource,
  createTestApp,
  type ErrorBody,
  insertReservation,
  loginAs,
  slot,
  spOffice,
  useTestDatabase,
} from "./helpers";

useTestDatabase();

describe("cadastro de locais (AC-06)", () => {
  it("admin cria local; colaboradores listam e consultam", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const member = await loginAs(api, "member");

    const created = await api.post<Location>(
      "/locations",
      { ...spOffice, businessDays: [5, 1, 3, 2, 4, 1] },
      admin.cookie,
    );

    expect(created.status).toBe(201);
    expect(locationSchema.parse(created.body)).toMatchObject({
      name: "Escritório SP",
      timezone: "America/Sao_Paulo",
      businessDays: [1, 2, 3, 4, 5],
      opensAt: "08:00",
      closesAt: "18:00",
    });

    const list = await api.get<Location[]>("/locations", member.cookie);
    expect(list.body).toEqual([created.body]);
    const one = await api.get<Location>(`/locations/${created.body.id}`, member.cookie);
    expect(one.body).toEqual(created.body);
  });

  it.each<[string, Partial<LocationInput>]>([
    ["fuso inexistente", { timezone: "Marte/Base_Alpha" }],
    ["fechamento antes da abertura", { opensAt: "18:00", closesAt: "08:00" }],
    ["fechamento igual à abertura", { opensAt: "08:00", closesAt: "08:00" }],
    ["horário fora do passo de 15 min", { opensAt: "08:10" }],
    ["sem dias úteis", { businessDays: [] }],
    ["dia da semana inválido", { businessDays: [7] }],
    ["nome vazio", { name: "   " }],
  ])("rejeita %s com 400", async (_label, override) => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");

    const res = await api.post<ErrorBody>("/locations", { ...spOffice, ...override }, admin.cookie);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("local inexistente → 404 LOCATION_NOT_FOUND", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const id = "00000000-0000-4000-8000-000000000000";

    const get = await api.get<ErrorBody>(`/locations/${id}`, admin.cookie);
    const put = await api.put<ErrorBody>(`/locations/${id}`, spOffice, admin.cookie);

    for (const res of [get, put]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("LOCATION_NOT_FOUND");
    }
  });
});

describe("mudança de horário não é retroativa (AC-24 / RN-10)", () => {
  async function setup() {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const member = await loginAs(api, "member");
    const location = await createLocation();
    const ipe = await createResource(location.id, { name: "Ipê" });
    // Próxima segunda, 17:00–18:00.
    const late = await api.post<Reservation>(
      "/reservations",
      slot(ipe.id, "2027-03-15", "17:00", "18:00"),
      member.cookie,
    );
    expect(late.status).toBe(201);
    return { api, admin, member, location, ipe, late: late.body };
  }

  it("informa a contagem, lista as reservas e mantém todas confirmadas", async () => {
    const { api, admin, member, location, late } = await setup();

    const res = await api.put<LocationUpdateResponse>(
      `/locations/${location.id}`,
      { ...spOffice, closesAt: "17:00" },
      admin.cookie,
    );

    expect(res.status).toBe(200);
    expect(res.body.location.closesAt).toBe("17:00");
    expect(res.body.reservationsOutsideHours).toBe(1);

    const outside = await api.get<Reservation[]>(
      `/locations/${location.id}/reservations-outside-hours`,
      admin.cookie,
    );
    expect(outside.body.map((r) => r.id)).toEqual([late.id]);

    const mine = await api.get<Reservation[]>("/reservations/me", member.cookie);
    expect(mine.body.find((r) => r.id === late.id)?.status).toBe("confirmed");
  });

  it("novas reservas e edições seguem o horário novo; cancelar continua permitido", async () => {
    const { api, admin, member, location, ipe, late } = await setup();
    await api.put(`/locations/${location.id}`, { ...spOffice, closesAt: "17:00" }, admin.cookie);

    const again = await api.post<ErrorBody>(
      "/reservations",
      slot(ipe.id, "2027-03-22", "17:00", "18:00"),
      member.cookie,
    );
    expect(again.status).toBe(422);
    expect(again.body.error.code).toBe("OUTSIDE_BUSINESS_HOURS");

    const editTitle = await api.patch<ErrorBody>(
      `/reservations/${late.id}`,
      { title: "Só o título" },
      member.cookie,
    );
    expect(editTitle.status).toBe(422);
    expect(editTitle.body.error.code).toBe("OUTSIDE_BUSINESS_HOURS");

    const moveInside = await api.patch<Reservation>(
      `/reservations/${late.id}`,
      { startAt: "2027-03-15T16:00:00-03:00", endAt: "2027-03-15T17:00:00-03:00" },
      member.cookie,
    );
    expect(moveInside.status).toBe(200);

    const cancel = await api.post<Reservation>(
      `/reservations/${late.id}/cancel`,
      undefined,
      member.cookie,
    );
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe("cancelled");
  });

  it("mudança de fuso também entra na contagem (EC-05)", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const member = await loginAs(api, "member");
    const location = await createLocation();
    const ipe = await createResource(location.id);
    await api.post("/reservations", slot(ipe.id, "2027-03-15", "08:00", "09:00"), member.cookie);

    // 08:00 em São Paulo são 07:00 em Manaus: antes da abertura.
    const res = await api.put<LocationUpdateResponse>(
      `/locations/${location.id}`,
      { ...spOffice, timezone: "America/Manaus" },
      admin.cookie,
    );

    expect(res.body.reservationsOutsideHours).toBe(1);
  });

  it("não conta reservas passadas, em andamento nem canceladas", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const location = await createLocation();
    const ipe = await createResource(location.id);
    const base = { resourceId: ipe.id, userId: admin.user.id };
    await insertReservation({
      ...base,
      startAt: "2027-03-09T17:00:00-03:00",
      endAt: "2027-03-09T18:00:00-03:00",
    });
    await insertReservation({
      ...base,
      startAt: "2027-03-10T14:00:00-03:00",
      endAt: "2027-03-10T18:00:00-03:00",
    });
    await insertReservation({
      ...base,
      startAt: "2027-03-15T17:00:00-03:00",
      endAt: "2027-03-15T18:00:00-03:00",
      status: "cancelled",
    });

    const res = await api.put<LocationUpdateResponse>(
      `/locations/${location.id}`,
      { ...spOffice, closesAt: "12:00" },
      admin.cookie,
    );

    expect(res.body.reservationsOutsideHours).toBe(0);
  });
});
