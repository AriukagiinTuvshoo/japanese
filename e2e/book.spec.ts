import { expect, test } from "@playwright/test";

test("Ном: улаан товч цагаан, бэлтгэх", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/#/book");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  const btn = page.getByRole("button", { name: /Ном бэлтгэх|Дахин бэлтгэх/ });
  await expect(btn).toBeVisible({ timeout: 20_000 });
  expect(await btn.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(255, 255, 255)");

  await btn.click();
  await page.waitForTimeout(8000);
  await expect(page.getByRole("button", { name: "PDF болгож татах" })).toBeVisible();
});