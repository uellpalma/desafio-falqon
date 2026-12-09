import { expect, test } from "@playwright/test";

test.describe("Health check", () => {
  test("a home mostra a API online com o banco ok", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Reseerve" })).toBeVisible();
    await expect(page.getByText("API online")).toBeVisible();
    await expect(page.getByTestId("db-status")).toHaveText("DB ok");
  });

  test("o botão refaz a verificação", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("API online")).toBeVisible();

    const healthRequest = page.waitForResponse((res) => res.url().endsWith("/api/health"));
    await page.getByRole("button", { name: "Verificar novamente" }).click();

    expect((await healthRequest).status()).toBe(200);
  });

  test("mostra API offline quando a API não responde", async ({ page }) => {
    await page.route("**/api/health", (route) => route.abort());
    await page.goto("/");

    await expect(page.getByText("API offline")).toBeVisible();
  });
});
