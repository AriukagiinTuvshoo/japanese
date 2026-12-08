import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, hash: string) {
  await page.goto(`/${hash}`);
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.locator("main h1").first()).toBeVisible();
}

test("#/reading/read-n2-2 шууд нээхэд өгүүллэг 404-гүй нээгдэнэ", async ({ page }) => {
  await open(page, "#/reading/read-n2-2");

  await expect(page.locator("main h1")).toContainText("自転車通勤");
  await expect(page.locator("main")).toContainText("Дугуйгаар ажилдаа явах");
  await expect(page.getByText("Хуудас олдсонгүй")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/reading\/read-n2-2$/);
});

test("хуучин `%2F` линк зөв хаяг руу автоматаар шилжинэ", async ({ page }) => {
  await open(page, "#/reading%2Fread-n2-2");

  await expect(page.locator("main h1")).toContainText("自転車通勤");
  await expect(page.getByText("Хуудас олдсонгүй")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/reading\/read-n2-2$/);
});

test("Home-ийн үргэлжлүүлэх уншлагын карт detail руу ороно", async ({ page }) => {
  await open(page, "#/home");

  const card = page.locator('main a[href^="#/reading/"]').first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  const link = await card.getAttribute("href");
  expect(link).toMatch(/^#\/reading\/[^/?#]+$/);

  await card.click();
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.getByText("Хуудас олдсонгүй")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/reading\/.+/);
});

test("⌘K цэсээс Уншлага руу шилжихэд 404 болохгүй", async ({ page }) => {
  await open(page, "#/home");
  await page.keyboard.press("Control+k");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /Уншлага/ }).first().click({ timeout: 15_000 });

  await expect(page).toHaveURL(/#\/reading$/);
  await expect(page.getByText("Хуудас олдсонгүй")).toHaveCount(0);
});

test("байхгүй уншлагын ID нь жагсаалт руу буцах товчтой (404 биш)", async ({ page }) => {
  /* Empty хуудас нь h1 биш p гарчигтай — `open()`-ийг ашиглахгүй. */
  await page.goto("/#/reading/read-n2-99");

  await expect(page.getByText("Хичээл олдсонгүй")).toBeVisible();
  await expect(page.getByRole("button", { name: /Уншлага/ })).toBeVisible();
  await expect(page.getByText("Хуудас олдсонгүй")).toHaveCount(0);
});
