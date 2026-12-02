#!/usr/bin/env node
/**
 * Жишээнүүдийн дутуу фуриганаг (fg) толь + уншилтаас автоматаар нөхнө.
 * ------------------------------------------------------------------
 * Эх өгөгдлийн (OpenJLPT → Tatoeba) нэг хэсэг жишээ өгүүлбэрт furigana
 * талбаргүй ирдэг. Энэ скрипт:
 *
 *   1. public/data/vocab/**, .cache/sources/jamdict-data/candidates.json
 *      -оос «үг → уншилт» толь бүрдүүлнэ (олон уншилттай үгийг алгасна);
 *   2. өгүүлбэрт толь-үгийг хамгийн уртаар тааруулж `{漢字|かんじ}` markup үүсгэнэ;
 *   3. зөвхөн бүх ханз уншилттай болсон өгүүлбэрийг л бичнэ — хагас
 *      тэмдэглэл нь суралцагчийг төөрөгдүүлэхгүйн тулд;
 *   4. буцааж задлахад эх өгүүлбэртэй яг ижил болохыг шалгана.
 *
 * Дараах тохиолдолд `fg`-г хөндөхгүй: өгүүлбэрт ханз байхгүй, эсвэл
 * танигдаагүй ханз үлдсэн.
 *
 * Ажиллуулах:
 *   npm run data:furigana           — бичнэ
 *   node scripts/backfill-furigana.mjs --dry — зөвхөн тайлан
 *
 * `npm run data:build` дараа дахин ажиллуулна (build нь эх сурвалжаас fg-г
 * дахин үүсгэдэг тул энэ нөхөлт хадгалагдахгүй).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "public/data");
const CANDIDATES = path.resolve(
  process.env.DATA_JMDICT_CANDIDATES ?? path.join(ROOT, ".cache/sources/jamdict-data/candidates.json"),
);
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];
const DRY = process.argv.includes("--dry");

const KANJI = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆]/;
const KANA = /[\u3040-\u309f\u30a0-\u30ffー]/;

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const hasKanji = (text) => KANJI.test(text);

/** markup-ыг буцааж задалж эх тексттэй тааруулна. */
function stripFurigana(text) {
  return text.replace(/\{([^{}|]+)\|([^{}|]+)\}/g, "$1");
}

// ── Толь ───────────────────────────────────────────────────────────────────────
const dict = new Map(); // word → Set(reading)
const addWord = (w, r) => {
  // Нэг тэмдэгтийн үг нь контекстээс хамаарч олон уншилттай (行 = い/ぎょう/こう,
  // 通 = つう/とお.り) тул автоматаар annotate хийхгүй — буруу ruby үүснэ.
  if (typeof w !== "string" || typeof r !== "string" || w.length < 2) return;
  if (!hasKanji(w) || !KANA.test(r)) return;
  if (!dict.has(w)) dict.set(w, new Set());
  dict.get(w).add(r);
};

for (const lv of LEVELS) {
  for (const entry of readJson(path.join(DATA, `vocab/${lv}.json`))) addWord(entry.w, entry.r);
}
const vocabSize = dict.size;
if (fs.existsSync(CANDIDATES)) {
  for (const c of readJson(CANDIDATES)) addWord(c.w, c.r);
} else {
  console.warn("  ⚠ JMdict candidates олдсонгүй — зөвхөн аппын үгийн сангаар ажиллана (npm run data:fetch)");
}

/** Олон уншилттай үг буруу ruby өгөх эрсдэлтэй тул хасагдана. */
const words = [...dict.entries()]
  .filter(([, readings]) => readings.size === 1)
  .map(([w, readings]) => [w, [...readings][0]]);

/**
 * Нуршуу үйл үгийн язгуур: 食べる → 食べ (уншилт たべ). Зөвхөн 2+ тэмдэгт,
 * эцэстээ кана агуулсан язгуурыг авна (行く → 行 гэх мэт нэг ханз язгуур
 * 行 = ぎょう гэж буруу уншигдах эрсдэлтэй тул хасагдана).
 */
const stems = new Map();
for (const [w, r] of words) {
  if (!KANA.test(w[w.length - 1])) continue;
  const stem = w.slice(0, -1);
  if (stem.length < 2 || !hasKanji(stem) || !KANA.test(stem[stem.length - 1])) continue;
  stems.set(stem, r.slice(0, -1));
}

const byFirst = new Map();
for (const [w, r] of [...words, ...stems.entries()].sort((a, b) => b[0].length - a[0].length)) {
  const key = w[0];
  if (!byFirst.has(key)) byFirst.set(key, []);
  byFirst.get(key).push([w, r]);
}

// ── Тэмдэглэл ──────────────────────────────────────────────────────────────────
/** Үгийг ханз/кана хэсгүүдэд хувааж, уншилтыг кана-загвараар тэгшитгэнэ. */
function align(word, reading) {
  const segments = [];
  let i = 0;
  while (i < word.length) {
    const kanji = hasKanji(word[i]);
    let j = i;
    while (j < word.length && hasKanji(word[j]) === kanji) j += 1;
    segments.push({ text: word.slice(i, j), kanji });
    i = j;
  }

  const out = [];
  let cursor = 0;
  for (let s = 0; s < segments.length; s += 1) {
    const segment = segments[s];
    if (segment.kanji) {
      out.push({ text: segment.text });
      continue;
    }
    if (s === 0) {
      if (!reading.startsWith(segment.text)) return null;
      cursor = segment.text.length;
      out.push({ text: segment.text });
      continue;
    }
    const at = reading.indexOf(segment.text, cursor);
    if (at < 0) return null;
    out[out.length - 1].ruby = reading.slice(cursor, at);
    cursor = at + segment.text.length;
    out.push({ text: segment.text });
  }
  if (out[out.length - 1].ruby === undefined) {
    out[out.length - 1].ruby = reading.slice(cursor);
  }
  for (const part of out) {
    if (part.kanji && !(part.ruby && KANA.test(part.ruby))) return null;
  }
  return out;
}

function annotate(sentence) {
  const parts = [];
  let i = 0;
  while (i < sentence.length) {
    const candidates = hasKanji(sentence[i]) ? byFirst.get(sentence[i]) : null;
    let hit = null;
    if (candidates) {
      for (const [word, reading] of candidates) {
        if (!sentence.startsWith(word, i)) continue;
        const aligned = align(word, reading);
        if (aligned) {
          hit = aligned;
          break;
        }
      }
    }
    if (hit) {
      parts.push(...hit);
      i += hit.reduce((total, part) => total + part.text.length, 0);
    } else {
      parts.push({ text: sentence[i] });
      i += 1;
    }
  }
  const fg = parts.map((part) => (part.ruby ? `{${part.text}|${part.ruby}}` : part.text)).join("");
  const bare = parts.filter((part) => !part.ruby && hasKanji(part.text)).length;
  return { fg, bare };
}

// ── Гүйцэтгэл ──────────────────────────────────────────────────────────────────
const stats = { missing: 0, filled: 0, bare: 0, kanaOnly: 0, mismatched: 0 };

function backfillExamples(examples) {
  let changed = 0;
  for (const example of examples ?? []) {
    if (!example?.ja || (typeof example.fg === "string" && example.fg.trim() !== "")) continue;
    stats.missing += 1;
    if (!hasKanji(example.ja)) {
      stats.kanaOnly += 1;
      continue;
    }
    const { fg, bare } = annotate(example.ja);
    if (bare) {
      stats.bare += 1;
      continue;
    }
    if (stripFurigana(fg) !== example.ja) {
      stats.mismatched += 1;
      continue;
    }
    example.fg = fg;
    stats.filled += 1;
    changed += 1;
  }
  return changed;
}

const files = [];

for (const lv of LEVELS) {
  const file = path.join(DATA, `vocab/${lv}.json`);
  const entries = readJson(file);
  const changed = backfillExamples(entries.flatMap((entry) => entry.ex ?? []));
  files.push([file, entries, changed]);
}
for (const name of fs.readdirSync(path.join(DATA, "grammar")).filter((entry) => entry.endsWith(".json"))) {
  const file = path.join(DATA, "grammar", name);
  const entries = readJson(file);
  const changed = backfillExamples(entries.flatMap((entry) => entry.ex ?? []));
  files.push([file, entries, changed]);
}

console.log(
  `толь: ${words.length.toLocaleString()} үг, ${stems.size.toLocaleString()} язгуур (үгийн сан ${vocabSize.toLocaleString()})`,
);
console.log(
  `дутуу fg: ${stats.missing} → нөхсөн ${stats.filled}, ханз таниагүй ${stats.bare}, ` +
    `ханзгүй өгүүлбэр ${stats.kanaOnly}, таараагүй ${stats.mismatched}`,
);

if (DRY) {
  console.log("--dry: файл бичээгүй");
} else {
  for (const [file, entries, changed] of files) {
    if (!changed) continue;
    fs.writeFileSync(file, `${JSON.stringify(entries)}\n`, "utf8");
  }
  console.log("✓ public/data/vocab/** болон public/data/grammar/** шинэчлэгдлээ");
}
