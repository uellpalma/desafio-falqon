import { expect, test } from "@playwright/test";
import { adminCredentials, login } from "./support";

test.describe("Ambiente e acesso", () => {
  test("a API responde pelo proxy do front com o banco ok", async ({ request }) => {
    const res = await request.get("/api/health");

    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok", db: "up" });
  });

  test("sem sessão, a home leva ao login", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("senha errada mostra erro e não entra", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminCredentials().email);
    await page.getByLabel("Senha").fill("senha-errada-123");
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("admin entra e sai", async ({ page }) => {
    const { email, password } = adminCredentials();
    await login(page, email, password);

    await page.getByRole("button", { name: "Admin E2E" }).click();
    await page.getByRole("menuitem", { name: "Sair" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/minhas-reservas");
    await expect(page).toHaveURL(/\/login$/);
  });
});
