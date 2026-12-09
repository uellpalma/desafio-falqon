import { expect, test } from "@playwright/test";
import {
  acceptInvite,
  adminApi,
  adminCredentials,
  chooseSlot,
  createOffice,
  inviteViaApi,
  login,
  resourceRow,
  testPassword,
  tomorrowIn,
  uniqueId,
} from "./support";

test("admin convida, colaboradora reserva e o segundo usuário vê o conflito", async ({
  page,
  browser,
}) => {
  const id = uniqueId();
  const api = await adminApi();
  const { locationName, resourceName } = await createOffice(api, id);
  const slot = { locationName, date: tomorrowIn(), start: "10:00", end: "11:00" };

  // 1. Admin convida a Bia pela tela de convites.
  const { email, password } = adminCredentials();
  await login(page, email, password);
  await page.goto("/admin/convites");
  await page.getByLabel("Nome").fill(`Bia ${id}`);
  await page.getByLabel("E-mail").fill(`bia-${id}@e2e.local`);
  await page.getByRole("button", { name: "Gerar convite" }).click();
  const biaLink = await page.getByLabel("Link do convite").inputValue();
  expect(biaLink).toMatch(/\/invite\/[\w-]+$/);

  // 2. Bia aceita o convite numa sessão nova e cai na tela de reserva.
  const biaContext = await browser.newContext();
  const bia = await biaContext.newPage();
  await acceptInvite(bia, biaLink, testPassword());

  // 3. Caio (segundo colaborador) entra e abre a reserva do mesmo horário.
  const caioContext = await browser.newContext();
  const caio = await caioContext.newPage();
  await acceptInvite(
    caio,
    await inviteViaApi(api, `Caio ${id}`, `caio-${id}@e2e.local`),
    testPassword(),
  );
  await chooseSlot(caio, slot);
  await expect(resourceRow(caio, resourceName).getByText("Disponível")).toBeVisible();
  await resourceRow(caio, resourceName).getByRole("button", { name: "Reservar" }).click();
  const caioDialog = caio.getByRole("dialog");
  await expect(caioDialog).toContainText(`Reservar ${resourceName}`);

  // 4. Bia reserva primeiro.
  await chooseSlot(bia, slot);
  await resourceRow(bia, resourceName).getByRole("button", { name: "Reservar" }).click();
  await bia.getByLabel("Título (opcional)").fill("Planejamento");
  await bia.getByRole("button", { name: "Confirmar reserva" }).click();
  await expect(bia.getByText(`${resourceName} reservada.`)).toBeVisible();
  await expect(resourceRow(bia, resourceName).getByText("Ocupado")).toBeVisible();

  // 5. Caio confirma depois: o diálogo continua aberto e mostra o horário ocupado.
  await caioDialog.getByRole("button", { name: "Confirmar reserva" }).click();
  await expect(caioDialog.getByRole("alert")).toHaveText(
    "Este recurso já está reservado nesse horário (ocupado das 10:00 às 11:00).",
  );
  await caioDialog.getByRole("button", { name: "Voltar" }).click();
  await expect(resourceRow(caio, resourceName).getByText("Ocupado")).toBeVisible();

  // 6. A reserva aparece em "Minhas reservas" da Bia, e não na do Caio.
  await bia.getByRole("link", { name: "Minhas reservas" }).click();
  await expect(resourceRow(bia, resourceName)).toContainText("Planejamento");
  await expect(resourceRow(bia, resourceName)).toContainText("10:00–11:00");
  await caio.getByRole("link", { name: "Minhas reservas" }).click();
  await expect(caio.getByText("Nenhuma reserva por vir")).toBeVisible();

  await biaContext.close();
  await caioContext.close();
  await api.dispose();
});
