import { expect, test, type Page } from "@playwright/test";

/**
 * N2 таамаг багц — split-screen уншлага, дүн шинжилгээний панель, +SRS,
 * оноо тооцогч. Бүх багц нь lazy chunk тул эхний дэлгэц хөнгөн хэвээр.
 */

async function openMock(page: Page, level = "N2") {
  await page.goto(`/#/mock?level=${level}`);
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.getByRole("heading", { name: "Жишиг JLPT шалгалт" })).toBeVisible({ timeout: 20_000 });
}

test("N2 дасгал: split-screen уншлага, анализ панель, +SRS", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openMock(page);

  await page.getByRole("tab", { name: /Таамаг/ }).click();
  await page.getByRole("button", { name: "Дасгалын горим" }).first().click();
  await expect(page.getByText(/^Асуулт 1 \/ 75/)).toBeVisible({ timeout: 25_000 });

  /* Уншлагын асуулт руу навигаторын шүүлтүүрээр шилжинэ. */
  await page.getByRole("button", { name: "Асуултын навигатор" }).click();
  await page.getByRole("button", { name: "読解", exact: true }).click();
  await page.locator('button[aria-label$="-р асуулт руу"]').first().click();

  const passage = page.getByTestId("passage-pane");
  const question = page.getByTestId("question-pane");
  await expect(passage).toBeVisible();
  const pb = (await passage.boundingBox())!;
  const qb = (await question.boundingBox())!;
  /* ≥1024px: пассаж зүүн багана, асуулт баруун багана. */
  expect(pb.x + pb.width).toBeLessThanOrEqual(qb.x + 2);

  /* «🔍 Яагаад гэдгийг харах» — дасгалд нээлттэй. */
  await page.getByRole("button", { name: /Яагаад гэдгийг харах/ }).click();
  await expect(page.getByText("Гол шалтгаан")).toBeVisible();

  const addSrs = page.getByRole("button", { name: /\+ SRS/ }).first();
  await expect(addSrs).toBeVisible();
  await addSrs.click();
  await expect(page.getByText("SRS-д орлоо").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem("nd:doc:local");
    return raw ? Object.keys((JSON.parse(raw) as { srs?: Record<string, unknown> }).srs ?? {}).length : 0;
  }), { timeout: 10_000 }).toBeGreaterThan(0);

  /* 390px: нэг багана болж, хэвтээ халилтгүй. */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  const stackedP = (await passage.boundingBox())!;
  const stackedQ = (await question.boundingBox())!;
  /* Нэг баганад: пассаж эхэнд, асуулт доор нь. */
  expect(stackedQ.y).toBeGreaterThan(stackedP.y);
  expect(stackedQ.x).toBeLessThanOrEqual(stackedP.x + 2);
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "390px хэвтээ халилтгүй").toBeLessThanOrEqual(1);
});

test("N2 шалгалтын горимд анализ хаалттай, оноо тооцогч 1280/390", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openMock(page);

  await page.getByRole("tab", { name: /Таамаг/ }).click();
  await page.getByRole("button", { name: "Шалгалтын горим" }).first().click();
  await expect(page.getByText(/^Асуулт 1 \/ 75/)).toBeVisible({ timeout: 25_000 });
  /* Илгээх хүртэл тайлбар товч огт байхгүй. */
  await expect(page.getByRole("button", { name: /Яагаад гэдгийг харах/ })).toHaveCount(0);

  /* Тооцогч руу буцна — горим солиход mock-ийн эхлэл дэлгэц. */
  await page.goto("/#/mock?level=N2");
  await page.reload();
  await page.getByRole("tab", { name: "Оноо тооцогч" }).click();
  await expect(page.getByRole("heading", { name: "Оноо тооцогч" })).toBeVisible({ timeout: 25_000 });
  /* Нийт босго нь 180-аас, N2-д 90. */
  await expect(page.getByText("Босго ≥90/180")).toBeVisible();

  const inputs = page.locator('input[aria-label*="зөв хариултын тоо"]');
  await expect(inputs).toHaveCount(19);
  const values = [5, 5, 3, 7, 5, 5, 12, 5, 5, 5, 9, 2, 3, 4, 5, 6, 5, 11, 4];
  for (let i = 0; i < values.length; i++) {
    await inputs.nth(i).fill(String(values[i]));
  }
  await expect(page.getByText("180").first()).toBeVisible();
  await expect(page.getByText("Тэнцэнэ").first()).toBeVisible();

  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px хэвтээ халилтгүй`).toBeLessThanOrEqual(1);
  }
});

test("mock табууд: N1-д N2 материал тайлбартай нуугдана, Day 7 бүтэн харагдана", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMock(page, "N1");

  /* Дөрвөн таб нэг дор. */
  await expect(page.getByRole("tab")).toHaveCount(4);
  await page.getByRole("tab", { name: /Таамаг/ }).click();
  await expect(page.getByText(/зөвхөн N2-д зориулагдсан/)).toBeVisible();

  await page.getByRole("button", { name: "N2 материал харах" }).click();
  const day7 = page.getByRole("button", { name: /Өдөр 7/ });
  await expect(day7).toBeVisible();
  const box = (await day7.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(1440);
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "1440px хэвтээ халилтгүй").toBeLessThanOrEqual(1);
});
