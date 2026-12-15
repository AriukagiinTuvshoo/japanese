import { expect, test } from "@playwright/test";

test("Ном: улаан товч цагаан, бэлтгэх", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/#/book");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  const btn = page.getByRole("button", { name: /Ном бэлтгэх|Дахин бэлтгэх/ });
  await expect(btn).toBeVisible({ timeout: 20_000 });
  expect(await btn.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(255, 255, 255)");

  await btn.click();
  await page.waitForTimeout(8000);
  await expect(page.getByRole("button", { name: "PDF болгож татах" })).toBeVisible();
});

test("Ном: MN/EN preview бүрэн солигдоно, хэвлэхэд хэл хадгалагдана", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#/book");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  /* EN — бэлтгэж, preview бүхэлдээ англи байх ёстой. */
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Build a printable book" })).toBeVisible();
  await page.getByRole("button", { name: /Prepare book|Prepare again/ }).click();
  const sheet = page.locator("article.book-root");
  await expect(sheet).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Download as PDF" })).toBeEnabled({ timeout: 60_000 });

  const enText = (await sheet.textContent()) ?? "";
  for (const s of [
    "Japanese Study Book", "Nihongo Dōjō · Japanese study platform",
    "Levels", "Rows", "Contents", "Generated",
    "Kanji (漢字)", "Vocabulary (語彙)", "Grammar (文法)",
  ]) {
    expect(enText, `EN preview «${s}» агуулна`).toContain(s);
  }
  for (const s of ["Япон хэлний сурах ном", "Сурах ном", "Түвшин", "Агуулга", "Үүсгэсэн", "Unreviewed"]) {
    expect(enText, `EN preview «${s}» агуулахгүй`).not.toContain(s);
  }
  expect(enText, "EN preview түүхий draft/auto тайлбаргүй").not.toMatch(/draft\s*[:0-9]|auto\s*[:0-9]/i);
  expect(await sheet.locator("footer").innerText()).toContain("Sources");

  /* Хэвлэх үед хэл болон preview хэвээр хадгалагдана. */
  await page.evaluate(() => {
    const w = window as unknown as { __ndPrinted: number; __ndPrintTitle: string; __ndPrintLang: string };
    w.__ndPrinted = 0;
    w.__ndPrintTitle = "";
    w.__ndPrintLang = "";
    window.print = () => { w.__ndPrinted += 1; w.__ndPrintTitle = document.title; w.__ndPrintLang = document.documentElement.lang; };
  });
  await page.getByRole("button", { name: "Download as PDF" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __ndPrinted?: number }).__ndPrinted)).toBe(1);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await page.evaluate(() => (window as unknown as { __ndPrintTitle?: string }).__ndPrintTitle)).toBe("Nihongo Dōjō — Japanese Study Book");
  expect(await page.evaluate(() => (window as unknown as { __ndPrintLang?: string }).__ndPrintLang)).toBe("en");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nd:doc:local") ?? "{}").profile?.language)).toBe("en");
  await expect(sheet).toContainText("Japanese Study Book");

  /* MN — нээлттэй preview нэн даруй монгол болно. */
  await page.getByRole("button", { name: "MN", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "mn");
  await expect(sheet).toContainText("Япон хэлний сурах ном");
  const mnText = (await sheet.textContent()) ?? "";
  for (const s of [
    "Япон хэлний сурах ном", "Nihongo Dōjō · Япон хэлний сургалт",
    "Түвшин", "Мөр", "Агуулга", "Үүсгэсэн",
    "Ханз (漢字)", "Үгийн сан (語彙)", "Дүрэм (文法)",
  ]) {
    expect(mnText, `MN preview «${s}» агуулна`).toContain(s);
  }
  for (const s of ["Japanese Study Book", "Japanese study platform", "Study book", "Study Book", "Levels", "Rows", "Contents", "Generated", "BOOK", "Save as PDF", "Unreviewed", "Хянагдаагүй"]) {
    expect(mnText, `MN preview «${s}» агуулахгүй`).not.toContain(s);
  }
  expect(mnText, "MN preview түүхий draft/auto тайлбаргүй").not.toMatch(/draft\s*[:0-9]|auto\s*[:0-9]/i);
  expect(await sheet.locator("footer").innerText()).toContain("Эх сурвалж");
  await page.evaluate(() => {
    const w = window as unknown as { __ndPrinted: number; __ndPrintTitle: string };
    w.__ndPrinted = 0;
    w.__ndPrintTitle = "";
  });
  await page.getByRole("button", { name: "PDF болгож татах" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __ndPrinted?: number }).__ndPrinted)).toBe(1);
  await expect(page.locator("html")).toHaveAttribute("lang", "mn");
  expect(await page.evaluate(() => (window as unknown as { __ndPrintTitle?: string }).__ndPrintTitle)).toBe("Nihongo Dōjō — Япон хэлний сурах ном");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nd:doc:local") ?? "{}").profile?.language)).toBe("mn");
  await expect(sheet).toContainText("Япон хэлний сурах ном");
});