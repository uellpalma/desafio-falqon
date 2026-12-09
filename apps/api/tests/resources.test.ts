import {
  type Reservation,
  type Resource,
  type ResourceUpdateResponse,
  resourceSchema,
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
  useTestDatabase,
} from "./helpers";

useTestDatabase();

describe("cadastro de recursos (AC-07)", () => {
  it("admin cria e edita um recurso", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const location = await createLocation();

    const created = await api.post<Resource>(
      "/resources",
      {
        locationId: location.id,
        type: "room",
        name: "Ipê",
        description: "TV e videoconferência",
        capacity: 8,
      },
      admin.cookie,
    );
    expect(created.status).toBe(201);
    expect(resourceSchema.parse(created.body)).toMatchObject({
      name: "Ipê",
      type: "room",
      capacity: 8,
      isActive: true,
    });
    expect(created.body).not.toHaveProperty("available");

    const renamed = await api.patch<ResourceUpdateResponse>(
      `/resources/${created.body.id}`,
      { name: "Sala Ipê", capacity: null },
      admin.cookie,
    );
    expect(renamed.status).toBe(200);
    expect(renamed.body.resource).toMatchObject({ name: "Sala Ipê", capacity: null, type: "room" });
  });

  it("rejeita local inexistente e capacidade inválida", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const location = await createLocation();

    const noLocation = await api.post<ErrorBody>(
      "/resources",
      { locationId: "00000000-0000-4000-8000-000000000000", type: "desk", name: "Mesa" },
      admin.cookie,
    );
    expect(noLocation.status).toBe(404);
    expect(noLocation.body.error.code).toBe("LOCATION_NOT_FOUND");

    const badCapacity = await api.post<ErrorBody>(
      "/resources",
      { locationId: location.id, type: "room", name: "Sala", capacity: 0 },
      admin.cookie,
    );
    expect(badCapacity.status).toBe(400);
  });

  it("recurso desativado some para colaboradores; o admin vê com includeInactive", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const member = await loginAs(api, "member");
    const location = await createLocation();
    const ipe = await createResource(location.id, { name: "Ipê" });
    await createResource(location.id, { name: "Jatobá" });

    const off = await api.patch<ResourceUpdateResponse>(
      `/resources/${ipe.id}`,
      { isActive: false },
      admin.cookie,
    );
    expect(off.body.resource.isActive).toBe(false);

    const names = async (cookie: string, query = "") =>
      (await api.get<Resource[]>(`/resources${query}`, cookie)).body.map((r) => r.name);

    expect(await names(member.cookie)).toEqual(["Jatobá"]);
    expect(await names(member.cookie, "?includeInactive=true")).toEqual(["Jatobá"]);
    expect(await names(admin.cookie)).toEqual(["Jatobá"]);
    expect(await names(admin.cookie, "?includeInactive=true")).toEqual(["Ipê", "Jatobá"]);

    expect((await api.get(`/resources/${ipe.id}`, member.cookie)).status).toBe(404);
    expect((await api.get(`/resources/${ipe.id}`, admin.cookie)).status).toBe(200);
  });
});

describe("desativar mantém as reservas futuras (AC-07a / EC-09)", () => {
  it("informa a contagem e mantém as reservas; os donos podem cancelar, mas não editar mantendo o recurso", async () => {
    const api = createTestApp();
    const admin = await loginAs(api, "admin");
    const ana = await loginAs(api, "member");
    const location = await createLocation();
    const ipe = await createResource(location.id, { name: "Ipê" });
    const jatoba = await createResource(location.id, { name: "Jatobá" });

    const first = await api.post<Reservation>(
      "/reservations",
      slot(ipe.id, "2027-03-11", "10:00", "11:00"),
      ana.cookie,
    );
    const second = await api.post<Reservation>(
      "/reservations",
      slot(ipe.id, "2027-03-12", "10:00", "11:00"),
      ana.cookie,
    );
    // Uma passada e uma cancelada não entram na contagem.
    await insertReservation({
      resourceId: ipe.id,
      userId: ana.user.id,
      startAt: "2027-03-09T10:00:00-03:00",
      endAt: "2027-03-09T11:00:00-03:00",
    });
    await insertReservation({
      resourceId: ipe.id,
      userId: ana.user.id,
      startAt: "2027-03-16T10:00:00-03:00",
      endAt: "2027-03-16T11:00:00-03:00",
      status: "cancelled",
    });

    const off = await api.patch<ResourceUpdateResponse>(
      `/resources/${ipe.id}`,
      { isActive: false },
      admin.cookie,
    );
    expect(off.body.futureReservationsCount).toBe(2);

    const mine = await api.get<Reservation[]>("/reservations/me", ana.cookie);
    const kept = mine.body.filter((r) => r.resource.id === ipe.id && r.status === "confirmed");
    expect(kept.map((r) => r.id)).toEqual([first.body.id, second.body.id]);
    expect(kept.every((r) => r.resource.isActive === false)).toBe(true);

    const newOne = await api.post<ErrorBody>(
      "/reservations",
      slot(ipe.id, "2027-03-17", "10:00", "11:00"),
      ana.cookie,
    );
    expect(newOne.body.error.code).toBe("RESOURCE_UNAVAILABLE");

    const keepResource = await api.patch<ErrorBody>(
      `/reservations/${first.body.id}`,
      { title: "mantendo o recurso" },
      ana.cookie,
    );
    expect(keepResource.status).toBe(422);
    expect(keepResource.body.error.code).toBe("RESOURCE_UNAVAILABLE");

    const moved = await api.patch<Reservation>(
      `/reservations/${first.body.id}`,
      { resourceId: jatoba.id },
      ana.cookie,
    );
    expect(moved.status).toBe(200);
    expect(moved.body.resource.name).toBe("Jatobá");

    const cancelled = await api.post<Reservation>(
      `/reservations/${second.body.id}/cancel`,
      undefined,
      ana.cookie,
    );
    expect(cancelled.status).toBe(200);

    // Reativar não altera nada nas reservas.
    const on = await api.patch<ResourceUpdateResponse>(
      `/resources/${ipe.id}`,
      { isActive: true },
      admin.cookie,
    );
    expect(on.body.futureReservationsCount).toBe(0);
  });
});

describe("disponibilidade (AC-08 / EC-16)", () => {
  async function setup() {
    const api = createTestApp();
    const member = await loginAs(api, "member");
    const location = await createLocation();
    const other = await createLocation({ name: "Escritório RJ" });
    const ipe = await createResource(location.id, { name: "Ipê" });
    await createResource(location.id, { name: "Jatobá" });
    await createResource(location.id, { name: "Mesa 01", type: "desk" });
    await createResource(other.id, { name: "Sala Rio" });
    await api.post("/reservations", slot(ipe.id, "2027-03-11", "10:00", "11:00"), member.cookie);
    return { api, member, location };
  }

  it("marca cada recurso como disponível ou não no intervalo, com filtros de tipo e local", async () => {
    const { api, member, location } = await setup();
    const query = new URLSearchParams({
      type: "room",
      locationId: location.id,
      start: "2027-03-11T10:30:00-03:00",
      end: "2027-03-11T11:30:00-03:00",
    });

    const res = await api.get<Resource[]>(`/resources?${query}`, member.cookie);

    expect(res.status).toBe(200);
    expect(res.body.map((r) => [r.name, r.available])).toEqual([
      ["Ipê", false],
      ["Jatobá", true],
    ]);
  });

  it("reserva encadeada não ocupa o intervalo seguinte", async () => {
    const { api, member, location } = await setup();
    const query = new URLSearchParams({
      locationId: location.id,
      type: "room",
      start: "2027-03-11T11:00:00-03:00",
      end: "2027-03-11T12:00:00-03:00",
    });

    const res = await api.get<Resource[]>(`/resources?${query}`, member.cookie);

    expect(res.body.find((r) => r.name === "Ipê")?.available).toBe(true);
  });

  it("sem start/end lista sem o campo available", async () => {
    const { api, member } = await setup();

    const res = await api.get<Resource[]>("/resources", member.cookie);

    expect(res.body.map((r) => r.name)).toEqual(["Ipê", "Jatobá", "Mesa 01", "Sala Rio"]);
    expect(res.body.every((r) => !("available" in r))).toBe(true);
  });

  it("só start ou só end → 400", async () => {
    const { api, member } = await setup();

    const res = await api.get<ErrorBody>(
      "/resources?start=2027-03-11T10:00:00-03:00",
      member.cookie,
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
