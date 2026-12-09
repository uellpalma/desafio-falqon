import { randomBytes } from "node:crypto";
import { type APIRequestContext, expect, type Page, request } from "@playwright/test";
import { WEB_URL } from "../env";

export const TIMEZONE = "America/Sao_Paulo";

export function adminCredentials() {
  const email = process.env.E2E_ADMIN_EMAIL;
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("globalSetup não definiu o admin do E2E");
  return { email, password };
}

/** Sufixo único por teste, para isolar os dados entre execuções e testes paralelos. */
export function uniqueId() {
  return `${process.env.E2E_RUN_ID ?? "run"}-${randomBytes(3).toString("hex")}`;
}

/** Senha de teste gerada na hora. */
export function testPassword() {
  return randomBytes(12).toString("base64url");
}

/** "YYYY-MM-DD" de amanhã no fuso do escritório. */
export function tomorrowIn(timeZone = TIMEZONE): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(tomorrow);
}

export async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/reservar$/);
}

/** Contexto de API logado como admin, para montar cenários sem passar pela UI. */
export async function adminApi(): Promise<APIRequestContext> {
  const api = await request.newContext({ baseURL: WEB_URL });
  const res = await api.post("/api/auth/login", { data: adminCredentials() });
  expect(res.status()).toBe(200);
  return api;
}

/** Local aberto todos os dias das 08:00 às 18:00 (o teste não depende do dia da semana). */
export async function createOffice(api: APIRequestContext, id: string) {
  const location = await api.post("/api/locations", {
    data: {
      name: `Escritório ${id}`,
      timezone: TIMEZONE,
      businessDays: [0, 1, 2, 3, 4, 5, 6],
      opensAt: "08:00",
      closesAt: "18:00",
    },
  });
  expect(location.status()).toBe(201);
  const { id: locationId, name } = (await location.json()) as { id: string; name: string };

  const resource = await api.post("/api/resources", {
    data: { locationId, type: "room", name: `Sala ${id}`, capacity: 6 },
  });
  expect(resource.status()).toBe(201);
  const { name: resourceName } = (await resource.json()) as { name: string };

  return { locationName: name, resourceName };
}

/** Convida pela API e devolve o link de aceite. */
export async function inviteViaApi(api: APIRequestContext, name: string, email: string) {
  const res = await api.post("/api/invitations", { data: { name, email, role: "member" } });
  expect(res.status()).toBe(201);
  const { token } = (await res.json()) as { token: string };
  return `/invite/${token}`;
}

export async function acceptInvite(page: Page, link: string, password: string) {
  await page.goto(link);
  await expect(page.getByText("Criar sua conta")).toBeVisible();
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByLabel("Confirme a senha").fill(password);
  await page.getByRole("button", { name: "Criar conta e entrar" }).click();
  await expect(page).toHaveURL(/\/reservar$/);
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** Na tela Reservar: escolhe local, dia (no calendário) e horário. */
export async function chooseSlot(
  page: Page,
  slot: { locationName: string; date: string; start: string; end: string },
) {
  await chooseOption(page, "Local", slot.locationName);

  await page.getByRole("button", { name: "Data" }).click();
  const [y, m, d] = slot.date.split("-");
  const day = page.locator(`[data-day="${d}/${m}/${y}"]`);
  // Amanhã pode cair no mês seguinte.
  if (!(await day.isVisible())) {
    await page.getByRole("button", { name: /próximo mês/i }).click();
  }
  await day.click();

  await chooseOption(page, "Início", slot.start);
  await chooseOption(page, "Fim", slot.end);
}

export function resourceRow(page: Page, resourceName: string) {
  return page.getByRole("row").filter({ hasText: resourceName });
}
