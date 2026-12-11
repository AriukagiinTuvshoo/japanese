import { expect, test } from "@playwright/test";

/**
 * Төлөвлөгөө — эхлүүлэх, идэвхтэй түвшний шошго, огнооны YYYY-MM-DD формат,
 * дотоод TTS текстийн арилгасан байдал. 390px дээр халилтгүй.
 */
test("Төлөвлөгөө: идэвхтэй түвшин, огноо, дотоод текстийн цэвэрлэгээ", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/plan");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  await expect(page.getByRole("heading", { name: "Миний төлөвлөгөө" })).toBeVisible();
  await expect(page.getByText(/TTS gate|хүний хяналт хүлээж/)).toHaveCount(0);
  await expect(page.locator("main")).toContainText("Огноог аккаунтын тохиргоо");

  const start = page.getByRole("button", { name: /Төлөвлөгөө эхлүүлэх/ });
  await expect(start).toBeEnabled({ timeout: 20_000 });
  await start.click();
  await page.waitForTimeout(1500);
  await page.goto("/#/plan");

  await expect(page.getByText("Идэвхтэй", { exact: true })).toBeVisible();
  await expect(page.getByText(/Эхэлсэн: \d{4}-\d{2}-\d{2}/)).toBeVisible();
  await expect(page.getByText(/TTS gate|хүний хяналт хүлээж/)).toHaveCount(0);

  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "390px хэвтээ халилтгүй").toBeLessThanOrEqual(1);
});
