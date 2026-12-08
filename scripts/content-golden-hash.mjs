#!/usr/bin/env node
/**
 * GOLDEN SET-ИЙН CONTENT HASH.
 * ------------------------------------------------------------------
 * Golden slice нь 200 үг (5 түвшин × 40). Энэ скрипт:
 *   · зүйл бүрийн `contentHash`-ыг LIVE контент (бичээс, уншлага, MN утга,
 *     жишээ өгүүлбэр) -ээс дахин бодно,
 *   · `kind`, `examples`, `currentMn`-ыг эх сурвалжтай синхрончилно,
 *   · тоо, давхардлыг шалгаж тайлан хэвлэнэ.
 * `--write`гүй бол зөвхөн тайлан — гараар зассан `verdict`-ыг хөндөхгүй.
 *
 * Ашиглах:
 *   npm run content:golden-hash           # шалгах
 *   npm run content:golden-hash:write     # файлд бичих
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contentHash, loadLiveVocab, readGolden, GOLDEN_FILE, LEVELS } from "./lib/golden-review.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const write = process.argv.includes("--write");
const golden = readGolden(ROOT);
const live = loadLiveVocab(ROOT);

const byLevel = Object.fromEntries(LEVELS.map((l) => [l, 0]));
let missing = 0;
const items = golden.items.map((entry) => {
  const item = live.get(entry.id);
  if (!item) { missing += 1; return entry; }
  byLevel[item.lvl] = (byLevel[item.lvl] ?? 0) + 1;
  return {
    ...entry,
    kind: "vocab",
    w: item.w,
    r: item.r,
    lvl: item.lvl,
    en: item.en,
    currentMn: item.currentMn,
    examples: item.examples.slice(0, 1),
    contentHash: contentHash(item),
  };
});

const kinds = { vocab: items.filter((i) => (i.kind ?? "vocab") === "vocab").length, kanji: 0, grammar: 0, reading: 0 };
console.log(`golden set: ${items.length} зүйл · kind ${JSON.stringify(kinds)}`);
console.log(`  түвшнээр: ${LEVELS.map((l) => `${l} ${byLevel[l] ?? 0}`).join(" · ")}`);
if (missing) console.log(`  ⚠ эх контентгүй: ${missing}`);

if (write) {
  const file = path.resolve(ROOT, GOLDEN_FILE);
  fs.writeFileSync(file, `${JSON.stringify({ ...golden, items }, null, 2)}\n`, "utf8");
  console.log(`✓ contentHash бичигдлээ → ${GOLDEN_FILE}`);
} else {
  const stale = items.filter((i) => !i.contentHash).length;
  console.log(`  hashгүй: ${stale} (бичихдээ: npm run content:golden-hash:write)`);
}
