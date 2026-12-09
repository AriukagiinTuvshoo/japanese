import { expect, test, type Page } from "@playwright/test";

/**
 * Жишиг шалгалт — Section Sprint + ★ од дараалал + debrief.
 *
 * Тест нь 5–15 минутын sprint-ийг бодитоор эхлүүлж, ★ асуултыг 4 байрлалд
 * бөглөж, илгээгээд, шалгалтын дүгнэлт хоёр хэмжээст (1280 / 390) зөв
 * рендэрлэгдэж, түүх localStorage-д бичигдсэнийг шалгана.
 */

async function open(page: Page) {
  await page.goto("/#/mock?level=N5");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.getByRole("heading", { name: "Жишиг JLPT шалгалт" })).toBeVisible({ timeout: 15_000 });
}

/** Асуулт бүрийг алгасаж, хэсгийг илгээнэ (хариулт шаардахгүй). */
async function skipSection(page: Page) {
  for (let i = 0; i < 60; i++) {
    const skip = page.getByRole("button", { name: "Алгасах", exact: true });
    if (await skip.isVisible().catch(() => false)) { await skip.click(); continue; }
    const plain = page.getByRole("button", { name: "Дуусгах", exact: true });
    if (await plain.isVisible().catch(() => false)) { await plain.click(); return; }
    const arrow = page.getByRole("button", { name: "Дуусгах →" });
    if (await arrow.isVisible().catch(() => false)) { await arrow.click(); return; }
    await page.waitForTimeout(80);
  }
  throw new Error("хэсгийг илгээх товч олдсонгүй");
}

test("Бүтэн шалгалт: хэсгүүд дараалан илгээгдэж, 180 онооны debrief гарна", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);

  await page.getByRole("button", { name: "▶ Шалгалт эхлэх" }).click();
  await expect(page.getByText(/^Асуулт 1 \/ 20/)).toBeVisible({ timeout: 25_000 });
  await skipSection(page);

  /* Хэсэг хоорондын завсарлага — pacing харагдана. */
  await expect(page.getByRole("button", { name: /Дараагийн хэсэг: Сонсгол/ })).toBeVisible();
  await page.getByRole("button", { name: /Дараагийн хэсэг: Сонсгол/ }).click();

  await expect(page.getByText(/^Асуулт 1 \/ 10/)).toBeVisible({ timeout: 20_000 });
  await skipSection(page);

  await expect(page.getByRole("heading", { name: "Шалгалтын дүгнэлт" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("/ 180").first()).toBeVisible();
  await expect(page.getByText("Хэсгийн задаргаа")).toBeVisible();
  await expect(page.getByText("Цагийн телеметр")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "390px хэвтээ халилтгүй").toBeLessThanOrEqual(1);
});

test("Section Sprint: ★ од дараалал илгээж, debrief 1280/390-д рендэрлэгдэнэ", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);

  await page.getByRole("button", { name: /од дараалал/ }).click();
  await expect(page.getByText(/Асуулт 1 \//)).toBeVisible({ timeout: 20_000 });

  /* ★ асуултыг навигатороор олно — 8 асуултын дотор заавал нэг байна. */
  let starIdx = -1;
  for (let i = 1; i <= 8; i++) {
    await page.getByRole("button", { name: "Асуултын навигатор" }).click();
    await page.getByRole("button", { name: `${i}-р асуулт руу` }).click();
    if (await page.getByTestId("star-order").isVisible().catch(() => false)) {
      starIdx = i;
      break;
    }
  }
  expect(starIdx, "★ од дараалах асуулт sprint-д байх ёстой").toBeGreaterThan(0);

  /* 4 хэсгийг дарж байрлуулна — бүрэн байрласны дараа л дараагийнх руу гарна. */
  const parts = page.getByTestId("star-part");
  await expect(parts).toHaveCount(4);
  for (let i = 0; i < 4; i++) await parts.nth(i).click();
  await expect(page.getByTestId("star-slot").first()).not.toHaveText("1");
  await expect(page.getByRole("button", { name: "Дараагийн →" })).toBeEnabled();

  /* Сүүлийн асуулт руу шилжиж, хариулаагүй ч илгээх боломжтойг шалгана. */
  await page.getByRole("button", { name: "Асуултын навигатор" }).click();
  await page.locator('main button[aria-label$="-р асуулт руу"]').last().click();
  const plainFinish = page.getByRole("button", { name: "Дуусгах", exact: true });
  if (await plainFinish.count()) await plainFinish.click();
  else await page.getByRole("button", { name: "Дуусгах →" }).click();
  await expect(page.getByRole("heading", { name: "Шалгалтын дүгнэлт" })).toBeVisible({ timeout: 15_000 });

  /* Оноо, хэсгийн босго, pacing, шүүлтүүр бүгд харагдана. */
  await expect(page.getByText(/\/ 60/)).toBeVisible();
  await expect(page.getByText(/босго/).first()).toBeVisible();
  await expect(page.getByText("Цагийн телеметр")).toBeVisible();
  for (const f of ["Бүгд", "Алдсан", "Тэмдэглэсэн", "Хэт удсан"]) {
    await expect(page.getByRole("button", { name: f, exact: true })).toBeVisible();
  }

  /* ★-ийн задлан шинжилгээ харагдана. */
  await expect(page.getByText("★", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Зөв хариулт").first()).toBeVisible();

  /* Түүх localStorage-д бүртгэгдсэн, review бүрэн хадгалагдсан. */
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem("nd:doc:local");
    if (!raw) return 0;
    const doc = JSON.parse(raw) as { exams?: { mode?: string; review?: unknown[] }[] };
    const last = doc.exams?.[doc.exams.length - 1];
    return last?.mode === "sprint" && (last.review?.length ?? 0) === 8 ? 1 : 0;
  }), { timeout: 10_000 }).toBe(1);

  /* Хэвтээ халилт — 1280 ба 390. */
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px хэвтээ халилтгүй`).toBeLessThanOrEqual(1);
  }
});
