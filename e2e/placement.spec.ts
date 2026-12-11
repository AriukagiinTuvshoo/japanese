import { expect, test } from "@playwright/test";

/**
 * Түвшин тогтоох — эхлэх карт, асуултын тоолуур нэг мөрөнд, «Мэдэхгүй» алгасах,
 * «Гарах» буцах. 390px дээр тоолуур хоёр мөр болж тасрахгүй.
 */
test("Түвшин тогтоох: эхлэл, тоолуур нэг мөр, алгасах ба гарах", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/placement");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  await expect(page.getByRole("heading", { name: "Түвшин тогтоох тест" })).toBeVisible();
  await expect(page.getByText("45 асуулт", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Канаас эхлэх" })).toBeVisible();

  await page.getByRole("button", { name: /Тест эхлэх/ }).click();
  const counter = page.getByText(/^1 \/ 45$/);
  await expect(counter).toBeVisible({ timeout: 20_000 });
  const box = (await counter.boundingBox())!;
  /* Нэг мөр: 12px фонт нь 20px орчим өндөртэй. Хоёр мөр бол 30px-ээс өндөр. */
  expect(box.height).toBeLessThan(26);

  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "390px хэвтээ халилтгүй").toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Мэдэхгүй (Алгасах)" }).click();
  await expect(page.getByText(/^2 \/ 45$/)).toBeVisible();

  await page.getByRole("button", { name: "← Гарах" }).click();
  await expect(page.getByRole("button", { name: /Тест эхлэх/ })).toBeVisible();
});
