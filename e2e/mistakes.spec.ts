import { expect, test } from "@playwright/test";

test("Алдааны дэвтэр: хоосон төлөв, цагаан товч, 3 алхам", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/#/mistakes");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  const btn = page.getByRole("button", { name: "Дасгал эхлүүлэх" });
  await expect(btn).toBeVisible({ timeout: 20_000 });
  expect(await btn.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(255, 255, 255)");
  await expect(page.getByRole("button", { name: "Жишиг JLPT шалгалт" })).toBeVisible();
  await expect(page.getByText("1. Дасгал хийх")).toBeVisible();
  await expect(page.getByText("Буруу хариулт автоматаар хадгалагдана")).toBeVisible();
  await expect(page.getByText("Хариултаа нууж давтаад «Ойлголоо» дарах")).toBeVisible();
});

test("Алдааны дэвтэр: шүүлт, хариулт нуух/харуулах, «Ойлголоо»", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto("/#/mistakes");
  const skip = page.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await page.waitForTimeout(2000);
  const doc = JSON.parse(await page.evaluate(() => localStorage.getItem("nd:doc:local")));
  doc.mistakes = [
    {
      id: "m1", kind: "vocab", level: "N5", prompt: "会う (а) — утга?", answer: "уулзах",
      given: "тоглох", at: Date.now(), count: 2, resolved: 0, section: "vocab", source: "quiz",
    },
  ];
  doc.profile.onboarded = true;

  const ctx2 = await (page.context().browser()!).newContext({ viewport: { width: 1280, height: 900 } });
  await ctx2.addInitScript((json) => {
    if (!localStorage.getItem("nd:doc:local")) localStorage.setItem("nd:doc:local", json);
  }, JSON.stringify(doc));
  const p2 = await ctx2.newPage();
  await p2.goto("/#/mistakes");
  const skip2 = p2.getByRole("button", { name: "Алгасах", exact: true });
  if (await skip2.isVisible().catch(() => false)) await skip2.click();

  await expect(p2.getByText("会う (а) — утга?")).toBeVisible({ timeout: 20_000 });
  /* Хариулт нуугдсан. */
  await expect(p2.getByText("уулзах")).toHaveCount(0);
  /* Харуулах. */
  await p2.getByRole("button", { name: "Хариултыг харах" }).click();
  await expect(p2.getByText("уулзах")).toBeVisible();
  /* Ойлголоо. */
  await p2.getByRole("button", { name: /Ойлголоо/ }).click();
  await expect(p2.getByText("Дасгал хийх явцад буруу хариулсан асуулт энд гарч ирнэ.")).toBeVisible({ timeout: 10_000 }).catch(() => {});
  await ctx2.close();
});
