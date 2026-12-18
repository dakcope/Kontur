import { test, expect } from "@playwright/test";
test.use({
  channel: process.env.CHANNEL,
  baseURL: process.env.BASE_URL || "http://127.0.0.1:8000",
});
test("Публикация, зачёт, личный вопрос и журнал", async ({ browser }) => {
  test.skip(!process.env.ISOLATED, "Запускается только на тестовом стенде");
  test.setTimeout(90000);
  async function enter(login: string) {
    const page = await browser.newPage({ baseURL: process.env.BASE_URL });
    await page.goto("/");
    await page.locator("[name=login]").fill(login);
    await page.locator("[name=password]").fill(login);
    await page.getByText("Войти", { exact: true }).click();
    await expect(page.locator("article h1")).toContainText(login);
    return page;
  }
  const a = await enter("admin");
  const title = "Практикум " + Date.now();
  await a.getByText("Преподавание", { exact: true }).click();
  await a.getByPlaceholder("Название курса").fill(title);
  await a.locator("select[name=owner]").selectOption({ label: "teacher" });
  await a.getByText("Создать", { exact: true }).click();
  await expect(a.locator(".toast")).toContainText("создан");
  const t = await enter("teacher");
  await t.locator(".card").filter({ hasText: title }).click();
  await t.getByRole("button", { name: "Урок", exact: true }).click();
  await t.getByLabel("Название").fill("Версии");
  await t.getByLabel("Текст · Markdown").fill("Проверьте язык");
  await t.getByText("Короткий ответ", { exact: true }).click();
  await t.getByPlaceholder("Текст вопроса").fill("Язык");
  await t.getByPlaceholder("Правильный ответ").fill("Python");
  await expect(t.getByRole("status")).toHaveText("Черновик сохранён");
  await t.reload();
  await expect(t.getByPlaceholder("Правильный ответ")).toHaveValue("Python");
  await t.getByText("Опубликовать", { exact: true }).click();
  await expect(t.getByRole("status")).toHaveText("Опубликовано");
  const u = await enter("user");
  await u.locator("aside").getByText("Каталог", { exact: true }).click();
  await u.locator(".card").filter({ hasText: title }).click();
  await u.getByText("Записаться на курс").click();
  await u.getByText("Открыть", { exact: true }).click();
  await u.getByPlaceholder("Одно или два слова").fill("python");
  await u.getByText("Проверить ответы").click();
  await expect(u.getByRole("status")).toContainText("зачтён");
  await u.getByPlaceholder("Вопрос преподавателю").fill("Какую версию?");
  await u.getByText("Отправить лично").click();
  await expect(u.locator(".toast")).toContainText("Отправлено");
  await t.reload();
  await t.locator("aside").getByText("Сообщения").click();
  await t.locator(".line").filter({ hasText: "Версии" }).first().click();
  await t.getByPlaceholder("Личный ответ").fill("3.13");
  await t.getByText("Ответить", { exact: true }).click();
  await expect(t.getByText("3.13", { exact: false }).first()).toBeVisible();
  await t.locator("aside").getByText("Преподавание").click();
  await t.locator(".card").filter({ hasText: title }).click();
  await t.getByText("Журнал", { exact: true }).click();
  await expect(t.locator("summary")).toContainText("1 из 1");
  await Promise.all([a.close(), t.close(), u.close()]);
});
