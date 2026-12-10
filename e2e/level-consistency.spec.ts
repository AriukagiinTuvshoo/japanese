import { expect, test, type Page } from "@playwright/test";

/**
 * Түвшний шүүлтийн уялдаа — N5–N1 бүрт жагсаалт нь тухайн түвшний контентыг
 * харуулж, толгойн N5–N1 сонгогч ижил түвшинг идэвхтэй гэж тэмдэглэнэ.
 *
 * Мөн `#/listening` (query-гүй) нь профайлын түвшинг дагах ёстой — өмнө нь
 * үргэлж N5 болж, сонгогч N2 байхад N5 хичээл харагддаг байв.
 */

const LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;

/** Жагсаалтын хуудас бүрийн хаяг ба хуудсанд заавал харагдах түвшний шошго. */
const PAGES: { name: string; to: (l: string) => string; label: (l: string) => RegExp }[] = [
  { name: "үг", to: (l) => `#/vocab?level=${l}`, label: (l) => new RegExp(`\\(${l}\\)`) },
  { name: "ханз", to: (l) => `#/kanji?level=${l}`, label: (l) => new RegExp(`\\(${l}\\)`) },
  { name: "дүрэм", to: (l) => `#/grammar?level=${l}`, label: (l) => new RegExp(`\\(${l}\\)`) },
  { name: "уншлага", to: (l) => `#/reading?level=${l}`, label: (l) => new RegExp(`\\(${l}\\)`) },
];

async function open(page: Page, hash: string) {
  await page.goto(`/${hash}`);
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20_000 });
}

async function libraryLevels(page: Page): Promise<Record<string, string>> {
  return page.evaluate(async () => {
    const res = await fetch("/data/listening/lessons.json");
    const lib = (await res.json()) as { lessons: { id: string; level: string }[] };
    return Object.fromEntries(lib.lessons.map((l) => [l.id, l.level]));
  });
}

test("N5–N1 бүрт жагсаалт хоосон биш, түвшний заалт таарна", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });

  for (const level of LEVELS) {
    for (const p of PAGES) {
      await open(page, p.to(level));
      await expect(page.getByRole("button", { name: level, exact: true }).first())
        .toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText(p.label(level)).first()).toBeVisible();
      /* Жагсаалт үнэхээр рендэрлэгдсэн — хоосон төлөв биш.
         Контент JSON lazy ачаалдаг тул хүлээнэ. */
      await expect
        .poll(() => page.locator("main a[href], main button").count(), {
          timeout: 20_000,
          message: `${p.name} ${level}: жагсаалт`,
        })
        .toBeGreaterThan(5);
    }
  }
});

test("сонсгол: түвшин бүрт хичээл байна, query-гүй үед профайлын түвшинг дагана", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "#/");
  const byLevel = await libraryLevels(page);

  for (const level of LEVELS) {
    await open(page, `#/listening?level=${level}`);
    await expect(page.getByRole("button", { name: level, exact: true }).first())
      .toHaveAttribute("aria-pressed", "true");
    const chips = page.getByRole("group", { name: /Бүх түвшин|All levels/ });
    await expect(chips.getByRole("button", { name: `${level} · `, exact: false }).first()).toBeVisible();
    const card = page.locator('main a[href^="#/listening/listen-"]').first();
    await expect(card).toBeVisible();
    const id = (await card.getAttribute("href"))!.split("/").pop()!.split("?")[0];
    expect(byLevel[id], `${id} нь ${level} хичээл`).toBe(level);

    /* Detail дээр толгойн сонгогч ижил түвшинг идэвхтэй харуулна. */
    await card.click();
    await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: level, exact: true }).first())
      .toHaveAttribute("aria-pressed", "true");
    await page.goBack();
  }

  /* Профайлын түвшин N2 → `#/listening` (query-гүй) N2 хичээл харуулна. */
  await open(page, "#/");
  await page.getByRole("button", { name: "N2", exact: true }).first().click();
  await expect(page).toHaveURL(/level=N2/);
  await open(page, "#/listening");
  const card = page.locator('main a[href^="#/listening/listen-"]').first();
  await expect(card).toBeVisible();
  const id = (await card.getAttribute("href"))!.split("/").pop()!.split("?")[0];
  expect(byLevel[id]).toBe("N2");
});
