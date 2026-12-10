import { expect, test, type Page } from "@playwright/test";
import { toRomaji } from "../src/lib/text";

/**
 * Interaction smoke — render биш, үйлдэл.
 *
 * `test:routes`/`test:smoke` нь маршрут, asset-ыг л шалгадаг бол эдгээр тест
 * нь хэрэглэгчийн 5 үндсэн урсгалыг бодит browser дээр гүйцэтгэнэ.
 * Тест бүр шинэ context авдаг тул өгөгдөл (localStorage) тусгаарлагдана.
 */

/** Анхны ачаалалт дээр гардаг танилцуулгыг алгасаж, хуудсыг хүлээнэ. */
async function open(page: Page, hash: string) {
  await page.goto(`/${hash}`);
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  // Суралцах сесс идэвхтэй үед хуудасны h1 нуугддаг тул сессийн карт эсвэл
  // гарчгийн аль нэгийг хүлээнэ.
  await expect(
    page.locator("main h1").or(page.getByRole("button", { name: "Хариултыг харах" })).first(),
  ).toBeVisible();
}

test("3 карт үнэлэхэд SRS-д бичигдэнэ", async ({ page }) => {
  await open(page, "#/vocab?level=N5&tab=learn&quick=3");

  for (let i = 0; i < 3; i++) {
    const reveal = page.getByRole("button", { name: "Хариултыг харах" });
    await expect(reveal).toBeVisible({ timeout: 15_000 });
    await reveal.click();
    await page.getByRole("button", { name: /Мэднэ/ }).click();
  }

  // Бичилт 350ms-аар debounce хийгддэг тул хадгалагдсан doc-ыг хүлээнэ.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const raw = localStorage.getItem("nd:doc:local");
          if (!raw) return 0;
          const doc = JSON.parse(raw) as { srs?: Record<string, unknown> };
          return Object.keys(doc.srs ?? {}).length;
        }),
      { timeout: 10_000 },
    )
    .toBe(3);
});

test("шалгалтын 3 асуултад хариулж урагшилна", async ({ page }) => {
  await open(page, "#/quiz?level=N5");

  // Эхний шалгалтын төрлийг сонгоно (карт бүр нь `button.card`).
  await page.locator("main button.card").first().click();

  await expect(page.getByText(/Асуулт 1 \//)).toBeVisible({ timeout: 20_000 });
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByText(new RegExp(`Асуулт ${i} /`))).toBeVisible();
    await page.getByRole("button", { name: /^1/ }).click();
    await expect(page.getByText(/Зөв!|Буруу/)).toBeVisible();
    await page.getByRole("button", { name: /Дараагийн →/ }).click();
  }
  await expect(page.getByText(/Асуулт 4 \//)).toBeVisible();
});

test("төлөвлөгөө үүсгэхэд Today 5 даалгавар гарна (сонсголтой)", async ({ page }) => {
  await open(page, "#/plan");

  const start = page.getByRole("button", { name: /Төлөвлөгөө эхлүүлэх/ });
  await expect(start).toBeEnabled({ timeout: 20_000 });
  await start.click();

  await page.goto("/#/today");
  /* Үг, ханз, дүрэм, уншлага, сонсгол — сонсгол нь TTS сангаас ирдэг. */
  await expect(page.getByText(/^\d+\/5 даалгавар$/)).toBeVisible({ timeout: 15_000 });
});

test("толь бичгээс «水» хайхад илэрц олдоно", async ({ page }) => {
  await open(page, "#/dict");

  await page.getByRole("textbox").first().fill("水");
  const hitChip = page.getByText(/^\d+ илэрц$/);
  await expect(hitChip).toBeVisible({ timeout: 15_000 });

  const hits = Number((await hitChip.textContent())?.replace(/\D+/g, ""));
  expect(hits).toBeGreaterThan(0);
  await expect(page.locator('main a[href*="#/kanji/"], main a[href*="#/vocab/"]').first()).toBeVisible();
});

test("цэсийн бүлэг хураагдаж, сонголт дахин ачаалахад хадгалагдана", async ({ page }) => {
  await open(page, "#/today");
  await page.getByRole("button", { name: "Цэс", exact: true }).click();

  const library = page.getByRole("button", { name: "Сурах сан", exact: true });
  await expect(library).toHaveAttribute("aria-expanded", "true");
  await library.click();
  await expect(library).toHaveAttribute("aria-expanded", "false");

  await page.reload();
  await page.getByRole("button", { name: "Цэс", exact: true }).click();
  await expect(page.getByRole("button", { name: "Сурах сан", exact: true })).toHaveAttribute("aria-expanded", "false");
});

test("кана шалгалтад нэг зөв хариулт өгнө", async ({ page }) => {
  await open(page, "#/kana");
  // Анхдагч харагдац нь үсгийн хүснэгт — шалгалтын таб руу шилжинэ.
  await page.getByRole("button", { name: /Шалгалт/ }).click();

  /* Сонголтууд санамсаргүй эрэмбэлэгддэг тул «эхний ромажийг дарах» нь
     ~25% магадлалтайгаар буруу байсан (8 оролдлогоор ч тогтворгүй).
     Үсгийн дуудлагын товчны шошгоноос канаг уншиж, ромажийг бодно. */
  const speak = page.getByRole("button", { name: /дуудлагыг сонсох/ }).first();
  await expect(speak).toBeVisible({ timeout: 15_000 });
  const kana = ((await speak.getAttribute("aria-label")) ?? "").replace(" дуудлагыг сонсох", "").trim();
  await page.getByRole("button", { name: toRomaji(kana), exact: true }).click();

  await expect(page.getByText(/Зөв!/)).toBeVisible();
});
