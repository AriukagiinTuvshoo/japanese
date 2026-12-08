import { expect, test, type Page } from "@playwright/test";

/** Анхны танилцуулгыг алгасаж, хуудсыг хүлээнэ. */
async function open(page: Page, hash: string) {
  await page.goto(`/${hash}`);
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.locator("main h1").first()).toBeVisible();
}

const readDoc = (page: Page) => page.evaluate(() => {
  const raw = localStorage.getItem("nd:doc:local");
  return raw ? JSON.parse(raw) as {
    srs?: Record<string, unknown>;
    readingDone?: string[];
    listeningDone?: string[];
    activity?: Record<string, { reading?: number; listening?: number; min?: number }>;
  } : null;
});

test("TTS хичээл: горим солих, асуултад хариулах, өдрийн явцад бүртгэх", async ({ page }) => {
  await open(page, "#/listening?level=N5");
  await page.getByRole("link", { name: /あしたの よてい/ }).first().click();
  await expect(page.locator("main h1")).toContainText("あしたの よてい");
  // Phase 2 gate: батлагдаагүй хичээл «Загвар» гэж тодорхой харагдана.
  await expect(page.getByText("Загвар · хяналт хүлээж байна").first()).toBeVisible();

  // Скриптгүй горимд япон текст нуугддаг.
  await page.getByRole("tab", { name: "Скриптгүй" }).click();
  await expect(page.getByText("Скрипт нуугдсан — сонсоод утгыг таана уу.")).toBeVisible();

  // Япон скрипт рүү шилжихэд мөрүүд харагдана.
  await page.getByRole("tab", { name: "Япон скрипт" }).click();
  await expect(page.locator("main")).toContainText("友達を");

  // Ойлголтын асуултад шууд тайлбартай хариулна (товчны нэр «A …»/«B …»).
  await page.getByRole("button", { name: /^A 友達を 待ちます$/ }).click();
  await expect(page.getByText(/Зөв\./)).toBeVisible();
  await page.getByRole("button", { name: /^B 二枚$/ }).click();
  await expect(page.getByText("2/2 зөв")).toBeVisible();
  await expect(page.getByText("✓ Өнөөдрийн зорилгод бүртгэгдсэн")).toBeVisible();

  await expect.poll(async () => (await readDoc(page))?.listeningDone ?? [], { timeout: 10_000 })
    .toContain("listen-n5-schedule");
  await expect.poll(async () => {
    const doc = await readDoc(page);
    const days = Object.values(doc?.activity ?? {});
    return days.reduce((a, d) => Math.max(a, d.listening ?? 0), 0);
  }, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);

  /* Phase 1 × Phase 3: хичээлийн минут нэгдсэн өдрийн зорилгод орсон эсэх. */
  await expect.poll(async () => {
    const doc = await readDoc(page);
    const days = Object.values(doc?.activity ?? {});
    return days.reduce((a, d) => Math.max(a, d.min ?? 0), 0);
  }, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);

  await open(page, "#/");
  await expect(page.locator("main").getByText(/2\/30/).first()).toBeVisible({ timeout: 10_000 });
});

test("Уншлагын үгийг 1 дарлтаар SRS-д нэмнэ", async ({ page }) => {
  await open(page, "#/reading/read-n5-1");
  await page.getByRole("button", { name: /Үгийн сан/ }).first().click();

  const chip = page.locator("main button.w-full").first();
  await chip.click();
  await page.getByRole("button", { name: "+ SRS-д нэмэх" }).last().click();
  await expect(page.getByRole("button", { name: "✓ SRS-д орсон" })).toBeVisible();
  await expect.poll(async () => Object.keys((await readDoc(page))?.srs ?? {}).length, { timeout: 10_000 }).toBe(1);

  /* Phase 1 × Phase 2: уншлагын минут нэгдсэн өдрийн зорилгод орсон эсэх. */
  await page.getByRole("button", { name: "✓ Дуусгах", exact: true }).click();
  await expect.poll(async () => (await readDoc(page))?.readingDone ?? [], { timeout: 10_000 })
    .toContain("read-n5-1");
  await expect.poll(async () => {
    const doc = await readDoc(page);
    const days = Object.values(doc?.activity ?? {});
    return days.reduce((a, d) => Math.max(a, d.min ?? 0), 0);
  }, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);

  await open(page, "#/");
  await expect(page.locator("main").getByText(/2\/30/).first()).toBeVisible({ timeout: 10_000 });
});

test("Сонсголын үгийг 1 дарлтаар SRS-д нэмнэ (давхардалгүй)", async ({ page }) => {
  await open(page, "#/listening/listen-n5-schedule");

  const chip = page.getByRole("button", { name: /授業/ }).last();
  await chip.click();
  const add = page.getByRole("button", { name: "+ SRS-д нэмэх" }).last();
  await expect(add).toBeVisible();
  await add.click();
  await expect(page.getByRole("button", { name: "✓ SRS-д орсон" })).toBeVisible();

  await expect.poll(async () => Object.keys((await readDoc(page))?.srs ?? {}).length, { timeout: 10_000 }).toBe(1);
  // Дахин нэмэх товч идэвхгүй — хоёр дахь карт үүсэхгүй.
  await expect(page.getByRole("button", { name: "✓ SRS-д орсон" })).toBeDisabled();
  expect(Object.keys((await readDoc(page))?.srs ?? {})).toHaveLength(1);
});
