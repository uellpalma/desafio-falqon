import type { Location, Resource } from "@reseerve/shared";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { emptyTimeSelection, type TimeSelection } from "@/lib/slots";
import { ReservationForm, type ReservationFormValues } from "./reservation-form";

// "Agora" = quarta, 10/03/2027, 14:07 em São Paulo.
const NOW = new Date("2027-03-10T14:07:00-03:00");

const location: Location = {
  id: "8f0c4a62-0000-4000-8000-000000000001",
  name: "Escritório SP",
  timezone: "America/Sao_Paulo",
  businessDays: [1, 2, 3, 4, 5],
  opensAt: "08:00",
  closesAt: "18:00",
};

const resources: Resource[] = [
  {
    id: "8f0c4a62-0000-4000-8000-000000000002",
    locationId: location.id,
    type: "room",
    name: "Ipê",
    description: null,
    capacity: 8,
    isActive: true,
  },
];

function renderForm(
  overrides: {
    resourceId?: string | null;
    selection?: TimeSelection;
    title?: string;
    error?: unknown;
  } = {},
) {
  const onSubmit = vi.fn<(values: ReservationFormValues) => void>();
  render(
    <ReservationForm
      location={location}
      resources={resources}
      defaultValues={{
        resourceId:
          overrides.resourceId === undefined ? (resources[0]?.id ?? null) : overrides.resourceId,
        selection: overrides.selection ?? emptyTimeSelection,
        title: overrides.title ?? "",
      }}
      submitLabel="Salvar"
      isPending={false}
      error={overrides.error ?? null}
      onSubmit={onSubmit}
    />,
  );
  return { onSubmit, user: userEvent.setup() };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("<ReservationForm /> (AC-25)", () => {
  it("mostra o conflito com o intervalo ocupado sem fechar o formulário", () => {
    const error = new ApiError(409, {
      error: {
        code: "RESERVATION_CONFLICT",
        message: "Este recurso já está reservado nesse horário.",
        details: { startAt: "2027-03-11T13:00:00.000Z", endAt: "2027-03-11T14:00:00.000Z" },
      },
    });

    renderForm({ selection: { date: "2027-03-11", start: "10:00", end: "11:00" }, error });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Este recurso já está reservado nesse horário (ocupado das 10:00 às 11:00).",
    );
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("mostra a mensagem do código para reserva no passado (EC-02)", () => {
    const error = new ApiError(422, {
      error: { code: "RESERVATION_IN_PAST", message: "Não é possível reservar no passado." },
    });

    renderForm({ error });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Esse horário já passou. Escolha um horário futuro.",
    );
  });

  it("só habilita o envio com recurso e horário completos", () => {
    renderForm({ selection: { date: "2027-03-11", start: "10:00", end: null } });

    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("envia o intervalo em UTC a partir do horário do local", async () => {
    const { onSubmit, user } = renderForm({
      selection: { date: "2027-03-11", start: "10:00", end: "11:30" },
      title: "   ",
    });

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(onSubmit).toHaveBeenCalledWith({
      resourceId: resources[0]?.id,
      startAt: "2027-03-11T13:00:00.000Z",
      endAt: "2027-03-11T14:30:00.000Z",
      title: null,
    });
  });

  it("desabilita no calendário os dias passados e fora do expediente", async () => {
    const { user } = renderForm();

    await user.click(screen.getByRole("button", { name: "Data" }));
    const grid = await screen.findByRole("grid");
    const day = (ddmmyyyy: string) => {
      const button = grid.querySelector<HTMLButtonElement>(`[data-day="${ddmmyyyy}"]`);
      if (!button) throw new Error(`Dia ${ddmmyyyy} não encontrado`);
      return button;
    };

    expect(day("09/03/2027")).toBeDisabled(); // ontem
    expect(day("10/03/2027")).toBeEnabled(); // hoje, ainda há horários
    expect(day("11/03/2027")).toBeEnabled();
    expect(day("13/03/2027")).toBeDisabled(); // sábado
    expect(day("14/03/2027")).toBeDisabled(); // domingo
  });

  it("lista só os inícios futuros dentro do expediente", async () => {
    const { user } = renderForm({ selection: { date: "2027-03-10", start: null, end: null } });

    await user.click(screen.getByRole("combobox", { name: "Início" }));
    const listbox = await screen.findByRole("listbox");
    const options = within(listbox)
      .getAllByRole("option")
      .map((o) => o.textContent);

    expect(options[0]).toBe("14:15");
    expect(options.at(-1)).toBe("17:45");
    expect(options).not.toContain("14:00");
    expect(options).not.toContain("18:00");
  });

  it("indica o fuso e o expediente do local", () => {
    renderForm();

    expect(
      screen.getByText(
        "Horários de Escritório SP, no fuso America/Sao_Paulo (GMT-3). Expediente das 08:00 às 18:00.",
      ),
    ).toBeInTheDocument();
  });
});

describe("<ReservationForm /> com o formulário aberto enquanto o tempo passa (EC-02)", () => {
  it("remove dos inícios o horário que acabou de passar", async () => {
    // Só o intervalo de 30 s do useNow é interceptado; os demais timers (usados pelo
    // Testing Library e pelo Base UI) continuam reais.
    const realSetInterval = globalThis.setInterval;
    let tick: (() => void) | undefined;
    vi.spyOn(globalThis, "setInterval").mockImplementation(((handler: () => void, ms?: number) => {
      if (ms === 30_000) {
        tick = handler;
        return 0;
      }
      return realSetInterval(handler, ms);
    }) as typeof setInterval);
    vi.setSystemTime(new Date("2027-03-10T14:14:40-03:00"));

    const { user } = renderForm({ selection: { date: "2027-03-10", start: null, end: null } });
    const firstStart = async () => {
      await user.click(screen.getByRole("combobox", { name: "Início" }));
      const listbox = await screen.findByRole("listbox");
      const first = within(listbox).getAllByRole("option")[0]?.textContent;
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
      return first;
    };

    expect(await firstStart()).toBe("14:15");
    expect(tick).toBeDefined();

    // Um minuto depois (14:15:40), no próximo tick do useNow.
    act(() => {
      vi.setSystemTime(new Date("2027-03-10T14:15:40-03:00"));
      tick?.();
    });

    expect(await firstStart()).toBe("14:30");
  });
});
