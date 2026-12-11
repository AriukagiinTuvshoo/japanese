import { expect, test } from "@playwright/test";

test("Толь: q=症状 нь хамааралгүй үг авчрахгүй", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/#/dict?q=%E7%97%87%E7%8A%B6");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  await expect(page.getByText("症状").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("会う")).toHaveCount(0);
  await expect(page.getByText("青")).toHaveCount(0);

  /* Clear товч нь хайлтыг цэвэрлэнэ. */
  await page.getByRole("button", { name: "Цэвэрлэх" }).click();
  await expect(page.getByText("Хайлт хийнэ үү")).toBeVisible();

  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
