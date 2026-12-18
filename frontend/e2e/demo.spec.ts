import { test, expect } from "@playwright/test";
test.use({
  channel: process.env.CHANNEL,
  baseURL: process.env.BASE_URL || "http://127.0.0.1:8000",
});
test("Курсы Python", async ({ page }) => {
  await page.goto("/");
  await page.locator("[name=login]").fill("user");
  await page.locator("[name=password]").fill("user");
  await page.getByText("Войти", { exact: true }).click();
  await expect(page.locator(".card")).toHaveCount(3);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 960 });
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.CAPTURE)
      await page.screenshot({ path: "../docs/home-" + width + ".png" });
    await page.getByTitle("Сменить тему").click();
  }
  await page.getByText("Продолжить", { exact: true }).click();
  await expect(page.locator(".question")).toHaveCount(10);
  await expect(page.locator("pre").first()).toBeVisible();
});
