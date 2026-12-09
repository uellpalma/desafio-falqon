import { describe, expect, it } from "vitest";
import {
  hasStarted,
  intervalsOverlap,
  isInPast,
  isValidReservationInterval,
} from "./reservation-rules";

const at = (iso: string) => new Date(iso);

describe("isValidReservationInterval (RN-03)", () => {
  it("aceita intervalos alinhados em 15 min", () => {
    expect(isValidReservationInterval(at("2027-03-10T10:00:00Z"), at("2027-03-10T10:15:00Z"))).toBe(
      true,
    );
    expect(isValidReservationInterval(at("2027-03-10T10:45:00Z"), at("2027-03-11T09:30:00Z"))).toBe(
      true,
    );
  });

  it.each([
    ["minutos fora do passo", "2027-03-10T10:10:00Z", "2027-03-10T11:00:00Z"],
    ["fim fora do passo", "2027-03-10T10:00:00Z", "2027-03-10T10:20:00Z"],
    ["segundos", "2027-03-10T10:00:30Z", "2027-03-10T11:00:00Z"],
    ["milissegundos", "2027-03-10T10:00:00.001Z", "2027-03-10T11:00:00Z"],
    ["fim igual ao início", "2027-03-10T10:00:00Z", "2027-03-10T10:00:00Z"],
    ["fim antes do início", "2027-03-10T11:00:00Z", "2027-03-10T10:00:00Z"],
  ])("rejeita %s", (_label, start, end) => {
    expect(isValidReservationInterval(at(start), at(end))).toBe(false);
  });

  it("rejeita datas inválidas", () => {
    expect(isValidReservationInterval(new Date("x"), at("2027-03-10T10:00:00Z"))).toBe(false);
  });

  it("alinha no horário local em fusos com offset de 30 e 45 min", () => {
    // 10:00 em Kolkata (+05:30) e em Kathmandu (+05:45) caem em múltiplos de 15 min do epoch.
    expect(
      isValidReservationInterval(at("2027-03-10T10:00:00+05:30"), at("2027-03-10T11:00:00+05:30")),
    ).toBe(true);
    expect(
      isValidReservationInterval(at("2027-03-10T10:00:00+05:45"), at("2027-03-10T10:15:00+05:45")),
    ).toBe(true);
  });
});

describe("isInPast (RN-01)", () => {
  const now = at("2027-03-10T14:07:00-03:00");

  it("início exatamente agora não é passado", () => {
    expect(isInPast(now, now)).toBe(false);
  });

  it("um milissegundo antes de agora é passado", () => {
    expect(isInPast(new Date(now.getTime() - 1), now)).toBe(true);
  });

  it("depois de agora não é passado", () => {
    expect(isInPast(at("2027-03-10T14:15:00-03:00"), now)).toBe(false);
  });
});

describe("hasStarted (RN-05)", () => {
  const now = at("2027-03-10T14:00:00Z");

  it("considera iniciada a partir do instante de início", () => {
    expect(hasStarted(now, now)).toBe(true);
    expect(hasStarted(at("2027-03-10T13:45:00Z"), now)).toBe(true);
  });

  it("não iniciada antes do início", () => {
    expect(hasStarted(at("2027-03-10T14:15:00Z"), now)).toBe(false);
  });
});

describe("intervalsOverlap (RN-02)", () => {
  const base = { startAt: at("2027-03-10T10:00:00Z"), endAt: at("2027-03-10T11:00:00Z") };
  const iv = (start: string, end: string) => ({
    startAt: at(`2027-03-10T${start}:00Z`),
    endAt: at(`2027-03-10T${end}:00Z`),
  });

  it.each([
    ["começa dentro", iv("10:30", "11:30")],
    ["termina dentro", iv("09:30", "10:30")],
    ["contida", iv("10:15", "10:45")],
    ["contém", iv("09:00", "12:00")],
    ["idêntica", iv("10:00", "11:00")],
  ])("sobrepõe quando %s", (_label, other) => {
    expect(intervalsOverlap(base, other)).toBe(true);
    expect(intervalsOverlap(other, base)).toBe(true);
  });

  it.each([
    ["encadeada depois", iv("11:00", "12:00")],
    ["encadeada antes", iv("09:00", "10:00")],
    ["separada", iv("13:00", "14:00")],
  ])("não sobrepõe quando %s", (_label, other) => {
    expect(intervalsOverlap(base, other)).toBe(false);
    expect(intervalsOverlap(other, base)).toBe(false);
  });
});
