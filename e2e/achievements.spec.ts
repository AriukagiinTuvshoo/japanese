import { expect, test } from "@playwright/test";

test("Амжилт: heatmap 7×12, тэмдэг, шүүлтүүр", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/#/achievements");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  await expect(page.getByRole("heading", { name: "Амжилт", exact: true })).toBeVisible({ timeout: 20_000 });

  const cells = page.locator(".inline-grid span.aspect-square");
  await expect(cells).toHaveCount(84);

  /* Бүгд → 22 тэмдэг. */
  await expect(page.locator(".card").filter({ hasText: "· 0%" })).toHaveCount(22);

  await page.getByRole("button", { name: /Авсан/ }).click();
  await expect(page.locator(".card").filter({ hasText: "· 0%" })).toHaveCount(0);

  await page.getByRole("button", { name: /Бүгд/ }).click();
  await expect(page.locator(".card").filter({ hasText: "· 0%" })).toHaveCount(22);

  /* 1440/390 overflow. */
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});