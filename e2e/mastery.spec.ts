import { expect, test, type Page } from "@playwright/test";

/**
 * Mastery loop — алдсан асуулт → алдааны дэвтэр → SRS → re-test → readiness.
 *
 * Sprint-ийг бүхэлд нь алгасаж 8 алдаа үүсгэнэ, debrief-ээс SRS-д нэмнэ,
 * алдааны дэвтэрт re-test хийж зөв хариулна (passes=1), эцэст нь Progress-ийн
 * бэлэн байдлын индекс 1280/390/320-д хэвтээ халилтгүй рендэрлэгдэхийг
 * шалгана.
 */

interface BankMistake {
  id: string;
  prompt: string;
  options?: string[];
  answerIndex?: number;
  passes?: number;
  resolved?: number;
}

async function open(page: Page) {
  await page.goto("/#/mock?level=N5");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.getByRole("heading", { name: "Жишиг JLPT шалгалт" })).toBeVisible({ timeout: 15_000 });
}

async function readDoc(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem("nd:doc:local");
    return raw ? (JSON.parse(raw) as { mistakes?: BankMistake[]; srs?: Record<string, unknown> }) : null;
  });
}

test("алдаа → SRS → re-test → readiness цикл хаалттай ажиллана", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);

  /* ── 1. Sprint эхлүүлж, бүх асуултыг алгасна ── */
  await page.getByRole("button", { name: /Ханз уншилга/ }).click();
  await expect(page.getByText(/^Асуулт 1 \/ 8/)).toBeVisible({ timeout: 25_000 });
  for (let i = 0; i < 8; i++) {
    const skip = page.getByRole("button", { name: "Алгасах", exact: true });
    if (await skip.isVisible().catch(() => false)) { await skip.click(); continue; }
    await page.getByRole("button", { name: /^Дуусгах/ }).click();
  }
  await expect(page.getByRole("heading", { name: "Шалгалтын дүгнэлт" })).toBeVisible({ timeout: 20_000 });

  /* ── 2. Debrief → бүх алдааг SRS-д нэмнэ ── */
  const addAll = page.getByRole("button", { name: /^Бүгдийг SRS-д нэмэх/ });
  await expect(addAll).toBeVisible({ timeout: 10_000 });
  await addAll.click();
  await expect(page.getByText(/\d+ карт SRS-д нэмэгдлээ/)).toBeVisible({ timeout: 10_000 });

  /* Бичилт debounce-той тул хадгалагдсан doc-ыг хүлээнэ. */
  await expect.poll(async () => {
    const doc = await readDoc(page);
    const srs = Object.keys(doc?.srs ?? {}).length;
    return (doc?.mistakes?.length ?? 0) === 8 && srs >= 8 ? 1 : 0;
  }, { timeout: 10_000 }).toBe(1);

  /* ── 3. Алдааны дэвтэр: re-test бэлэн ── */
  await page.getByRole("button", { name: "Алдааны дэвтэр рүү" }).click();
  await expect(page.getByRole("heading", { name: "Алдааны дэвтэр" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Идэвхтэй 8/)).toBeVisible();
  await page.getByRole("button", { name: /^Алдсанаа дахин шалгах \(8\)/ }).click();

  /* ── 4. Re-test: асуулт бүрийн зөв хариултыг банкны snapshot-оос тааруулна ── */
  const bank = (await readDoc(page))?.mistakes ?? [];
  await expect(page.getByText(/^Асуулт 1 \/ 8/)).toBeVisible({ timeout: 15_000 });

  for (let i = 0; i < 8; i++) {
    await expect(page.getByText(new RegExp(`^Асуулт ${i + 1} / 8`))).toBeVisible();
    const options = page.locator('main .card-hero > div.mt-6.space-y-2\\.5 > button');
    const shown = await options.allInnerTexts();
    const texts = shown.map((s) => s.replace(/^\d+\s*/s, "").trim());
    const match = bank.find((m) => {
      const opts = (m.options ?? []).map((o) => o.replace(/\s+/g, "")).sort().join("|");
      return opts === texts.map((o) => o.replace(/\s+/g, "")).sort().join("|");
    });
    expect(match, `${i + 1}-р re-test асуулт банктай таарна`).toBeTruthy();
    await options.nth(match!.answerIndex ?? 0).click();
    await page.getByRole("button", { name: i === 7 ? /^Дуусгах/ : /^Дараагийн →/ }).click();
  }

  /* ── 5. Re-test дууссан: 8 бичилт бүгд passes=1 ── */
  await expect
    .poll(async () => {
      const doc = await readDoc(page);
      const list = doc?.mistakes ?? [];
      return list.length === 8 && list.every((m) => (m.passes ?? 0) >= 1) ? 1 : 0;
    }, { timeout: 15_000 })
    .toBe(1);

  /* ── 6. Readiness: Progress дээр 3 тулгуур + сул цэг ── */
  await page.goto("/#/progress");
  await expect(page.getByText("JLPT бэлэн байдлын индекс")).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText("Хамгийн сул 3 цэг")).toBeVisible();
  await expect(page.getByRole("button", { name: "Давтах →" }).first()).toBeVisible();

  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px хэвтээ халилтгүй`).toBeLessThanOrEqual(1);
  }
});

test("алдааны дэвтэр 390 ба 320-д халилтгүй", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await page.getByRole("button", { name: /Ханз уншилга/ }).click();
  await expect(page.getByText(/^Асуулт 1 \/ 8/)).toBeVisible({ timeout: 25_000 });
  for (let i = 0; i < 8; i++) {
    const skip = page.getByRole("button", { name: "Алгасах", exact: true });
    if (await skip.isVisible().catch(() => false)) { await skip.click(); continue; }
    await page.getByRole("button", { name: /^Дуусгах/ }).click();
  }
  await page.getByRole("button", { name: "Алдааны дэвтэр рүү" }).click();
  await expect(page.getByText(/Идэвхтэй 8/)).toBeVisible({ timeout: 20_000 });

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px хэвтээ халилтгүй`).toBeLessThanOrEqual(1);
  }
});
