import { expect, test } from "@playwright/test";

test("Профайл: цагаан товч, табууд, нөөцийн холбоос", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/account");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  const save = page.getByRole("button", { name: "Хадгалах", exact: true });
  await expect(save).toBeVisible({ timeout: 20_000 });
  expect(await save.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(255, 255, 255)");
  await expect(save).toBeDisabled();

  /* Нөөцийн холбоос шууд таб руу шилжинэ. */
  await page.getByRole("button", { name: /Нөөц · сэргээх →/ }).click();
  await expect(page.getByText("Файлаар нөөцлөх")).toBeVisible();

  await page.getByRole("button", { name: /^設? ?Сурах тохиргоо$/ }).click();
  await expect(page.getByText("Зорилтот түвшин").first()).toBeVisible();

  await page.getByRole("button", { name: /Профайл/ }).first().click();
  await expect(page.getByText("Харагдах нэр")).toBeVisible();

  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});