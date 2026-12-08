import { expect, test, type Page } from "@playwright/test";

/* Тест бүр 9 хуудсыг бүтнээр ачаалдаг — зэрэгцээ worker дээр 30с
   хүрэлцэхгүй. Assertion хэвээр, зөвхөн хугацааны хязгаар өргөн. */
test.describe.configure({ timeout: 90_000 });

/**
 * Гар утсаны хэмжилт — хэвтээ халилт ба хүрэх талбар.
 *
 * 320px бол хамгийн нарийн бодит дэлгэц (iPhone SE, хуучин Android).
 * Энэ тест нь «нүдээр хараагүй» регрессийг барина: шинэ карт/товч нэмэхэд
 * халилт эсвэл 44px-ээс жижиг талбар гарвал CI улаан болно.
 *
 * Дүрэм:
 *  - `document.scrollWidth` контентын өргөнөөс хэтрэхгүй (ховолтын 1px хүлцээ);
 *  - бүх товч/сонголт ≥44px өндөр; зөвхөн дүрсэн (`aria-label`) товчны
 *    өргөн ч ≥44px байна. Өгүүлбэр доторх үг-товч (`.inline-tap`, X-Ray
 *    уншилт) нь мөрийн зайг эвдэхгүйн тулд чөлөөлөгдөнө — WCAG 2.5.8-ийн
 *    «текст доторх зорилт» үл хамаарах дүрэм;
 *  - хаалттай drawer (`inert`) тооцохгүй — тэнд байгаа линк харагдахгүй.
 */
const ROUTES: [string, string][] = [
  ["нүүр", "#/"],
  ["үгийн сан", "#/vocab?level=N5"],
  ["уншлага", "#/reading?level=N5"],
  ["уншлагын текст", "#/reading/read-n5-1"],
  ["сонсгол", "#/listening?level=N5"],
  ["сонсголын хичээл", "#/listening/listen-n5-schedule"],
  ["кана", "#/kana"],
  ["бичих", "#/write?level=N5"],
  ["ахиц", "#/progress"],
];

async function open(page: Page, hash: string) {
  await page.goto(`/${hash}`);
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  // 8 зэрэгцээ worker дээр lazy chunk ачаалах нь 5с-ээс хэтэрч болно —
  // агуулга харагдахыг л хүлээнэ (assertion сулруулахгүй).
  await expect(page.locator("main h1").first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(600);
}

interface Report {
  overflow: number;
  small: string[];
  zoom: string[];
}

async function measure(page: Page): Promise<Report> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const visible = (el: Element) => {
      if (el.closest("[inert]")) return false;
      const style = getComputedStyle(el as HTMLElement);
      if (style.visibility === "hidden" || style.display === "none") return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const small: string[] = [];
    for (const el of document.querySelectorAll("button, select, [role=button]")) {
      if (el.classList.contains("inline-tap")) continue;
      if (!visible(el)) continue;
      const rect = el.getBoundingClientRect();
      const iconOnly = el.hasAttribute("aria-label");
      if (rect.height < 43.5 || (iconOnly && rect.width < 43.5)) {
        const text = (el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 16);
        small.push(`${el.tagName.toLowerCase()} ${Math.round(rect.width)}×${Math.round(rect.height)} «${text}»`);
      }
    }
    /* iOS Safari фокус дээр автоматаар томруулдаг — 16px-ээс бага талбар.
       `font-size` нь CSS-ээр 16px болсон эсэхийг шалгана. */
    const zoom: string[] = [];
    for (const el of document.querySelectorAll("input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea")) {
      if (!visible(el)) continue;
      const size = parseFloat(getComputedStyle(el as HTMLElement).fontSize);
      if (size < 15.5) zoom.push(`${el.tagName.toLowerCase()} ${size}px`);
    }
    return {
      overflow: document.documentElement.scrollWidth - vw,
      small: small.slice(0, 6),
      zoom: zoom.slice(0, 6),
    };
  });
}

test("1280px: бүх үндсэн хуудас халилтгүй", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [name, hash] of ROUTES) {
    await open(page, hash);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${name}: хэвтээ халилт ${overflow}px`).toBeLessThanOrEqual(1);
  }
});

for (const width of [320, 390]) {
  test(`${width}px: халилтгүй, хүрэх талбар ≥44px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    for (const [name, hash] of ROUTES) {
      await open(page, hash);
      const report = await measure(page);
      expect(report.overflow, `${name}: хэвтээ халилт ${report.overflow}px`).toBeLessThanOrEqual(1);
      expect(report.small, `${name}: 44px-ээс жижир талбар`).toEqual([]);
      expect(report.zoom, `${name}: iOS zoom өдөөх <16px талбар`).toEqual([]);
    }
  });
}
