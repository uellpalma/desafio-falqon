import { describe, expect, it } from "vitest";
import {
  type BusinessHours,
  isBusinessDay,
  isWithinBusinessHours,
  listDaySlots,
  localDateTimeToInstant,
  toLocalDateString,
  toLocalTimeString,
  weekdayOf,
} from "./business-hours";

const sp: BusinessHours = {
  timezone: "America/Sao_Paulo",
  businessDays: [1, 2, 3, 4, 5],
  opensAt: "08:00",
  closesAt: "18:00",
};

const iv = (start: string, end: string) => ({ startAt: new Date(start), endAt: new Date(end) });

describe("conversões de fuso", () => {
  it("converte data e hora local de São Paulo em instante UTC", () => {
    expect(localDateTimeToInstant("2027-03-10", "08:00", sp.timezone).toISOString()).toBe(
      "2027-03-10T11:00:00.000Z",
    );
  });

  it("formata data e hora no fuso do local, não em UTC", () => {
    // 01:30Z do dia 11 ainda é dia 10 em São Paulo.
    const instant = new Date("2027-03-11T01:30:00Z");
    expect(toLocalDateString(instant, sp.timezone)).toBe("2027-03-10");
    expect(toLocalTimeString(instant, sp.timezone)).toBe("22:30");
  });

  it("calcula o dia da semana da data local", () => {
    expect(weekdayOf("2027-03-10", sp.timezone)).toBe(3); // quarta
    expect(weekdayOf("2027-03-13", sp.timezone)).toBe(6); // sábado
    expect(weekdayOf("2027-03-14", sp.timezone)).toBe(0); // domingo
  });

  it("identifica dias úteis", () => {
    expect(isBusinessDay("2027-03-12", sp)).toBe(true);
    expect(isBusinessDay("2027-03-13", sp)).toBe(false);
  });
});

describe("isWithinBusinessHours (RN-08)", () => {
  it("aceita as bordas exatas de abertura e fechamento", () => {
    expect(
      isWithinBusinessHours(iv("2027-03-10T08:00:00-03:00", "2027-03-10T18:00:00-03:00"), sp),
    ).toBe(true);
  });

  it.each([
    ["começa antes da abertura", "2027-03-10T07:45:00-03:00", "2027-03-10T09:00:00-03:00"],
    ["termina depois do fechamento", "2027-03-10T17:00:00-03:00", "2027-03-10T18:15:00-03:00"],
    ["sábado", "2027-03-13T10:00:00-03:00", "2027-03-13T11:00:00-03:00"],
    ["domingo", "2027-03-14T10:00:00-03:00", "2027-03-14T11:00:00-03:00"],
    ["atravessa a meia-noite", "2027-03-10T17:00:00-03:00", "2027-03-11T09:00:00-03:00"],
  ])("rejeita quando %s", (_label, start, end) => {
    expect(isWithinBusinessHours(iv(start, end), sp)).toBe(false);
  });

  it("avalia o dia da semana no fuso do local, não em UTC", () => {
    const late = { ...sp, closesAt: "23:00" };
    // Sexta 21:00–22:00 em São Paulo já é sábado em UTC.
    expect(
      isWithinBusinessHours(iv("2027-03-12T21:00:00-03:00", "2027-03-12T22:00:00-03:00"), late),
    ).toBe(true);
    // Domingo 21:00 em São Paulo já é segunda em UTC: num local que só abre na segunda, continua fora.
    const mondayOnly = { ...late, businessDays: [1] };
    expect(
      isWithinBusinessHours(
        iv("2027-03-14T21:00:00-03:00", "2027-03-14T22:00:00-03:00"),
        mondayOnly,
      ),
    ).toBe(false);
  });

  describe("dia de início do horário de verão em America/New_York (EC-04)", () => {
    const ny: BusinessHours = {
      timezone: "America/New_York",
      businessDays: [0, 1, 2, 3, 4, 5, 6],
      opensAt: "09:00",
      closesAt: "17:00",
    };

    it("09:00 local muda de offset entre sábado (EST) e domingo (EDT)", () => {
      expect(localDateTimeToInstant("2027-03-13", "09:00", ny.timezone).toISOString()).toBe(
        "2027-03-13T14:00:00.000Z",
      );
      expect(localDateTimeToInstant("2027-03-14", "09:00", ny.timezone).toISOString()).toBe(
        "2027-03-14T13:00:00.000Z",
      );
    });

    it("usa o offset do próprio dia para checar o expediente", () => {
      // 13:00Z no domingo é 09:00 EDT: dentro. No sábado, 13:00Z é 08:00 EST: fora.
      expect(isWithinBusinessHours(iv("2027-03-14T13:00:00Z", "2027-03-14T14:00:00Z"), ny)).toBe(
        true,
      );
      expect(isWithinBusinessHours(iv("2027-03-13T13:00:00Z", "2027-03-13T14:00:00Z"), ny)).toBe(
        false,
      );
    });

    it("mantém a lista de horários locais do expediente", () => {
      const slots = listDaySlots("2027-03-14", ny);
      expect(slots[0]).toBe("09:00");
      expect(slots.at(-1)).toBe("17:00");
      expect(slots).toHaveLength(33);
    });
  });
});

describe("listDaySlots", () => {
  it("lista de 15 em 15 min da abertura ao fechamento, inclusive", () => {
    const slots = listDaySlots("2027-03-10", sp);
    expect(slots[0]).toBe("08:00");
    expect(slots[1]).toBe("08:15");
    expect(slots.at(-1)).toBe("18:00");
    expect(slots).toHaveLength(41);
  });

  it("respeita horários de abertura fora da hora cheia", () => {
    expect(listDaySlots("2027-03-10", { ...sp, opensAt: "08:45", closesAt: "09:30" })).toEqual([
      "08:45",
      "09:00",
      "09:15",
      "09:30",
    ]);
  });

  it("é vazia em dia não útil", () => {
    expect(listDaySlots("2027-03-13", sp)).toEqual([]);
  });
});
