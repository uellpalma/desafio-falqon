import type { BusinessHours } from "@reseerve/shared";
import { describe, expect, it } from "vitest";
import {
  endOptions,
  intervalToSelection,
  isSelectableDay,
  selectionToInterval,
  startOptions,
} from "./slots";

const sp: BusinessHours = {
  timezone: "America/Sao_Paulo",
  businessDays: [1, 2, 3, 4, 5],
  opensAt: "08:00",
  closesAt: "18:00",
};

// Quarta, 10/03/2027, 14:07 em São Paulo.
const now = new Date("2027-03-10T14:07:00-03:00");

describe("startOptions (AC-25)", () => {
  it("num dia futuro, vai da abertura até 15 min antes do fechamento", () => {
    const starts = startOptions("2027-03-11", sp, now);

    expect(starts[0]).toBe("08:00");
    expect(starts.at(-1)).toBe("17:45");
    expect(starts).not.toContain("18:00");
  });

  it("hoje, só a partir do próximo slot", () => {
    const starts = startOptions("2027-03-10", sp, now);

    expect(starts[0]).toBe("14:15");
    expect(starts).not.toContain("14:00");
  });

  it("um slot que começa exatamente agora ainda aparece (RN-01)", () => {
    expect(startOptions("2027-03-10", sp, new Date("2027-03-10T14:15:00-03:00"))[0]).toBe("14:15");
  });

  it("usa o fuso do local, não o do navegador", () => {
    const ny = { ...sp, timezone: "America/New_York", opensAt: "09:00", closesAt: "17:00" };
    // 14:07 em São Paulo = 12:07 em Nova York (EST).
    expect(startOptions("2027-03-10", ny, now)[0]).toBe("12:15");
  });
});

describe("endOptions", () => {
  it("começa 15 min depois do início e vai até o fechamento, sem duração máxima", () => {
    const ends = endOptions("2027-03-11", sp, "09:30");

    expect(ends[0]).toBe("09:45");
    expect(ends.at(-1)).toBe("18:00");
  });
});

describe("isSelectableDay (AC-25)", () => {
  it.each([
    ["ontem", "2027-03-09", false],
    ["hoje, com horários restantes", "2027-03-10", true],
    ["amanhã", "2027-03-11", true],
    ["sábado", "2027-03-13", false],
    ["domingo", "2027-03-14", false],
    ["daqui a dois anos", "2029-03-12", true],
  ])("%s → %s", (_label, date, expected) => {
    expect(isSelectableDay(date, sp, now)).toBe(expected);
  });

  it("hoje sem horários restantes fica desabilitado", () => {
    expect(isSelectableDay("2027-03-10", sp, new Date("2027-03-10T17:46:00-03:00"))).toBe(false);
  });
});

describe("conversão seleção ↔ intervalo", () => {
  it("monta o intervalo em UTC a partir do horário local", () => {
    expect(
      selectionToInterval({ date: "2027-03-11", start: "10:00", end: "11:30" }, sp.timezone),
    ).toEqual({ startAt: "2027-03-11T13:00:00.000Z", endAt: "2027-03-11T14:30:00.000Z" });
  });

  it("devolve null com seleção incompleta", () => {
    expect(
      selectionToInterval({ date: "2027-03-11", start: "10:00", end: null }, sp.timezone),
    ).toBe(null);
  });

  it("faz o caminho inverso para preencher a edição", () => {
    expect(
      intervalToSelection("2027-03-11T13:00:00.000Z", "2027-03-11T14:30:00.000Z", sp.timezone),
    ).toEqual({ date: "2027-03-11", start: "10:00", end: "11:30" });
  });
});
