import { expect, test, type Page } from "@playwright/test";

/**
 * Түвшний төлөвийн уялдаа — дээд талын N5–N1 сонгогчийн идэвхтэй төлөв,
 * нүүр хуудасны монгол/япон заалт хоёр нэг түвшинг харуулах ёстой.
 *
 * Өмнө нь нүүр «Дунд-дээд (N2)», MockExam/Plan «Дунд-ахисан» гэж хоёр өөр
 * монгол нэр харуулдаг байв. Одоо нэр нь `LEVEL_META`-ийн цорын ганц эх
 * сурвалжтай тул энэ тест нэр болон pressed төлөвийг хамт барина.
 */

async function openHome(page: Page) {
  await page.goto("/#/");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20_000 });
}

test("түвшин сольсны дараа сонгогч ба нүүр хуудас ижил түвшинг харуулна", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openHome(page);

  /* Дээд бар (lg+) дээрх N2 товч → профайл + URL хоёулаа N2 болно. */
  await page.getByRole("button", { name: "N2", exact: true }).first().click();
  await expect(page).toHaveURL(/level=N2/);

  await openHome(page);
  /* Нэг эх сурвалж: LEVEL_META-гийн монгол нэр + стандарт япон шошго. */
  await expect(page.getByText("Дунд-ахисан (N2) · 中上級").first()).toBeVisible();

  const n2 = page.getByRole("button", { name: "N2", exact: true }).first();
  const n5 = page.getByRole("button", { name: "N5", exact: true }).first();
  await expect(n2).toHaveAttribute("aria-pressed", "true");
  await expect(n5).toHaveAttribute("aria-pressed", "false");

  /* Хуудас дахин ачаалсны дараа ч pressed төлөв хадгалагдана. */
  await page.reload();
  await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "N2", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Дунд-ахисан (N2) · 中上級").first()).toBeVisible();
});
