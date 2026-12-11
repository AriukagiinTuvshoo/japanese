import { expect, test } from "@playwright/test";

/**
 * Ахиц · шинжилгээ — 30 хоногийн графикийн баганууд харагдана, hover tooltip
 * ажиллана, «Шалгалтын дасгал» товчны үсэг цагаан, бүх таб нээгдэнэ.
 */
test("Ахиц: график, tooltip, товчны өнгө, табууд", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/progress");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  await expect(page.getByRole("heading", { name: "Ахиц · шинжилгээ" })).toBeVisible({ timeout: 20_000 });

  /* 30 хоногийн график: 28 багана, бүгд зурагдсан (өндөр > 0). */
  const bars = page.locator("main .h-32 > div");
  await expect(bars).toHaveCount(28);
  const heights = await bars.evaluateAll((els) => els.map((el) => el.firstElementChild?.getBoundingClientRect().height ?? 0));
  expect(heights.filter((h) => h > 1).length).toBe(28);

  await bars.last().hover();
  await expect(bars.last().getByText(/\d{4}-\d{2}-\d{2} · \d+ мин · \d+ давталт/)).toBeVisible();

  /* Улаан товчны үсэг цэвэр цагаан. */
  const drill = page.getByRole("button", { name: "Шалгалтын дасгал" });
  await expect(drill).toBeVisible();
  expect(await drill.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(255, 255, 255)");

  for (const [tab, text] of [
    ["Түвшин тус бүр", "Түвшин тус бүрийн эзэмшил"],
    ["Сул тал", "Хамгийн төвөгтэй үгс/ханз"],
    ["Түүх", "Сүүлийн 28 хоног"],
  ] as const) {
    await page.getByRole("button", { name: tab }).click();
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
  }

  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "390px хэвтээ халилтгүй").toBeLessThanOrEqual(1);
});
