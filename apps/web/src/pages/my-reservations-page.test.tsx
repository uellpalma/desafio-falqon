import type { Reservation } from "@reseerve/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test/render";
import { MyReservationsPage } from "./my-reservations-page";

// "Agora" = quarta, 10/03/2027, 14:07 em São Paulo.
const NOW = new Date("2027-03-10T14:07:00-03:00");

let seq = 0;
function reservation(
  overrides: Partial<Reservation> & { startAt: string; endAt: string },
): Reservation {
  seq += 1;
  const id = `8f0c4a62-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  return {
    id,
    title: null,
    status: "confirmed",
    cancelledAt: null,
    createdAt: "2027-03-01T12:00:00.000Z",
    resource: {
      id: "8f0c4a62-0000-4000-9000-000000000001",
      name: "Ipê",
      type: "room",
      isActive: true,
    },
    location: {
      id: "8f0c4a62-0000-4000-9000-000000000002",
      name: "Escritório SP",
      timezone: "America/Sao_Paulo",
    },
    user: { id: "8f0c4a62-0000-4000-9000-000000000003", name: "Ana", email: "ana@empresa.com" },
    ...overrides,
  };
}

type Route = (init: RequestInit | undefined) => { status: number; body?: unknown };

function mockApi(routes: Record<string, Route>) {
  const calls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input), "http://localhost");
    const key = `${init?.method ?? "GET"} ${url.pathname.replace(/^\/api/, "")}${url.search}`;
    calls.push(key);
    const route = routes[key];
    if (!route) throw new Error(`Rota não mockada: ${key}`);
    const { status, body } = route(init);
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  return calls;
}

function renderPage() {
  renderWithQuery(
    <MemoryRouter>
      <MyReservationsPage />
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const rowOf = (text: string) => {
  const row = screen.getByText(text).closest("tr");
  if (!row) throw new Error(`Linha com "${text}" não encontrada`);
  return within(row);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("<MyReservationsPage />", () => {
  it("cancela com confirmação e atualiza a lista", async () => {
    const planning = reservation({
      title: "Planejamento",
      startAt: "2027-03-11T13:00:00.000Z",
      endAt: "2027-03-11T14:00:00.000Z",
    });
    let upcoming = [planning];
    const calls = mockApi({
      "GET /reservations/me?scope=upcoming": () => ({ status: 200, body: upcoming }),
      [`POST /reservations/${planning.id}/cancel`]: () => {
        upcoming = [{ ...planning, status: "cancelled", cancelledAt: NOW.toISOString() }];
        return { status: 200, body: upcoming[0] };
      },
    });
    const user = renderPage();

    await screen.findByText("Planejamento");
    await user.click(rowOf("Planejamento").getByRole("button", { name: "Cancelar" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Cancelar esta reserva?");
    expect(dialog).toHaveTextContent("Ipê");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar reserva" }));

    await waitFor(() => expect(rowOf("Planejamento").getByText("Cancelada")).toBeInTheDocument());
    expect(rowOf("Planejamento").queryByRole("button", { name: "Cancelar" })).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(calls).toContain(`POST /reservations/${planning.id}/cancel`);
  });

  it("'Manter' fecha a confirmação sem cancelar", async () => {
    const planning = reservation({
      title: "Planejamento",
      startAt: "2027-03-11T13:00:00.000Z",
      endAt: "2027-03-11T14:00:00.000Z",
    });
    const calls = mockApi({
      "GET /reservations/me?scope=upcoming": () => ({ status: 200, body: [planning] }),
    });
    const user = renderPage();

    await screen.findByText("Planejamento");
    await user.click(rowOf("Planejamento").getByRole("button", { name: "Cancelar" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Manter" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
  });

  it("mostra o erro da API na confirmação", async () => {
    const planning = reservation({
      title: "Planejamento",
      startAt: "2027-03-11T13:00:00.000Z",
      endAt: "2027-03-11T14:00:00.000Z",
    });
    mockApi({
      "GET /reservations/me?scope=upcoming": () => ({ status: 200, body: [planning] }),
      [`POST /reservations/${planning.id}/cancel`]: () => ({
        status: 422,
        body: { error: { code: "RESERVATION_LOCKED", message: "bloqueada" } },
      }),
    });
    const user = renderPage();

    await screen.findByText("Planejamento");
    await user.click(rowOf("Planejamento").getByRole("button", { name: "Cancelar" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar reserva" }));

    expect(
      await within(dialog).findByText(
        "Reservas canceladas ou que já começaram não podem ser alteradas.",
      ),
    ).toBeInTheDocument();
  });

  it("só oferece editar e cancelar em reservas confirmadas que ainda não começaram (RN-05)", async () => {
    mockApi({
      "GET /reservations/me?scope=upcoming": () => ({
        status: 200,
        body: [
          reservation({
            title: "Em andamento",
            startAt: "2027-03-10T17:00:00.000Z",
            endAt: "2027-03-10T18:00:00.000Z",
          }),
          reservation({
            title: "Futura",
            startAt: "2027-03-11T13:00:00.000Z",
            endAt: "2027-03-11T14:00:00.000Z",
          }),
          reservation({
            title: "Já cancelada",
            status: "cancelled",
            cancelledAt: "2027-03-09T12:00:00.000Z",
            startAt: "2027-03-12T13:00:00.000Z",
            endAt: "2027-03-12T14:00:00.000Z",
          }),
        ],
      }),
    });
    renderPage();

    await screen.findByText("Futura");
    expect(rowOf("Futura").getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(rowOf("Futura").getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    for (const title of ["Em andamento", "Já cancelada"]) {
      expect(rowOf(title).queryByRole("button", { name: "Editar" })).toBeNull();
      expect(rowOf(title).queryByRole("button", { name: "Cancelar" })).toBeNull();
    }
  });

  it("aba Passadas carrega o histórico sem ações", async () => {
    mockApi({
      "GET /reservations/me?scope=upcoming": () => ({ status: 200, body: [] }),
      "GET /reservations/me?scope=past": () => ({
        status: 200,
        body: [
          reservation({
            title: "Retro",
            startAt: "2027-03-09T13:00:00.000Z",
            endAt: "2027-03-09T14:00:00.000Z",
          }),
        ],
      }),
    });
    const user = renderPage();

    expect(await screen.findByText("Nenhuma reserva por vir")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Passadas" }));

    expect(await screen.findByText("Retro")).toBeInTheDocument();
    expect(rowOf("Retro").queryByRole("button")).toBeNull();
  });

  it("mostra horários no fuso do local", async () => {
    mockApi({
      "GET /reservations/me?scope=upcoming": () => ({
        status: 200,
        body: [
          reservation({
            title: "Fuso",
            startAt: "2027-03-11T13:00:00.000Z",
            endAt: "2027-03-11T14:30:00.000Z",
          }),
        ],
      }),
    });
    renderPage();

    expect(await screen.findByText(/10:00–11:30/)).toBeInTheDocument();
  });
});
