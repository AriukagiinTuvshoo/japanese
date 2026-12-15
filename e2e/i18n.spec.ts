import { expect, test } from "@playwright/test";

const MN_TITLE = "Nihongo Dōjō — Япон хэлний сургалт (N5–N1)";
const EN_TITLE = "Nihongo Dōjō — Japanese Study Platform (N5–N1)";
const ROUTES = ["home", "plan", "progress", "dict", "mistakes", "achievements", "account", "reading", "listening", "about", "book", "kanji", "grammar", "vocab"] as const;
const MN_FORBIDDEN = [
  "Unreviewed",
  "pending_review",
  "pending_mn_review",
  "gate NO",
  "Save as PDF",
  "Study book",
  "Japanese Study Book",
  "retrieval practice",
] as const;

const PAIRED: Record<string, { mn: string; en: string }> = {
  kanji: { mn: "Ханз (漢字)", en: "Kanji (漢字)" },
  grammar: { mn: "Дүрэм (文法)", en: "Grammar (文法)" },
  vocab: { mn: "Үгийн сан (語彙)", en: "Vocabulary (語彙)" },
  reading: { mn: "Уншлага (読解)", en: "Reading (読解)" },
  listening: { mn: "Сонсгол (聴解)", en: "Listening (聴解)" },
  dict: { mn: "Толь бичиг (辞書)", en: "Dictionary (辞書)" },
  plan: { mn: "Миний төлөвлөгөө (学習計画)", en: "My plan (学習計画)" },
  progress: { mn: "Ахиц · шинжилгээ (成績)", en: "Progress & analytics (成績)" },
  achievements: { mn: "Амжилт (実績)", en: "Achievements (実績)" },
};

test("Хэл солих: нэршил, цэс, гарчиг, япон нэр томьёо хоёр хэлэнд бүрэн солигдоно", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#/home");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  /* MN — аппын нэр, тайлбар, цэс монгол хэлээр. */
  await expect(page).toHaveTitle(MN_TITLE);
  const brand = page.locator("aside a[title]").filter({ hasText: "Nihongo Dōjō" }).first();
  await expect(brand).toContainText("Nihongo Dōjō");
  await expect(brand).toContainText("Япон хэлний сургалт");
  await expect(brand).not.toContainText("日本語道場");
  const mnAside = await page.locator("aside").innerText();
  expect(mnAside).toContain("Нүүр хуудас");
  for (const en of ["Dashboard", "Vocabulary", "Grammar", "Reading", "Listening", "Progress", "Achievements", "Settings"]) {
    expect(mnAside, `MN цэс «${en}» агуулахгүй`).not.toContain(en);
  }

  for (const route of ROUTES) {
    await page.goto(`/#/${route}`);
    await page.waitForTimeout(500);
    await expect(page.locator("html")).toHaveAttribute("lang", "mn");
    if (route === "home") {
      await expect(page).toHaveTitle(MN_TITLE);
    } else {
      expect(await page.title()).toContain(MN_TITLE);
    }
    const text = await page.locator("main").innerText();
    for (const bad of MN_FORBIDDEN) {
      expect(text, `MN #/${route} «${bad}» агуулахгүй`).not.toContain(bad);
    }
    const pair = PAIRED[route];
    if (pair) expect(text, `MN #/${route} «${pair.mn}» агуулна`).toContain(pair.mn);
  }

  /* EN — нэр, тайлбар, цэс, гарчиг, нэр томьёо англиар. */
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  for (const route of ROUTES) {
    await page.goto(`/#/${route}`);
    await page.waitForTimeout(500);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    if (route === "home") {
      await expect(page).toHaveTitle(EN_TITLE);
    } else {
      expect(await page.title()).toContain(EN_TITLE);
    }
    const text = await page.locator("main").innerText();
    /* Хэлний сонголтын "Монгол" гэдэг эх хэлний нэрээс бусад кирилл текстгүй. */
    expect(text.replace(/Монгол/g, ""), `EN #/${route} монгол текстгүй`).not.toMatch(/[А-Яа-яЁёӨөҮү]/);
    const pair = PAIRED[route];
    if (pair) expect(text, `EN #/${route} «${pair.en}» агуулна`).toContain(pair.en);
  }
  await expect(brand).toContainText("Japanese study platform");
  const enAside = await page.locator("aside").innerText();
  expect(enAside.replace(/Монгол/g, ""), "EN цэс монгол текстгүй").not.toMatch(/[А-Яа-яЁёӨөҮү]/);
  expect(enAside).toContain("Dashboard");

  /* Буцаад MN — цэс, нэршлийн холимог үлдэхгүй. */
  await page.getByRole("button", { name: "MN", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "mn");
  await page.goto("/#/home");
  await expect(page).toHaveTitle(MN_TITLE);
  await expect(brand).toContainText("Япон хэлний сургалт");
  expect(await page.locator("aside").innerText()).not.toContain("Dashboard");
});
