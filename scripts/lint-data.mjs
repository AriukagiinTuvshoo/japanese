#!/usr/bin/env node
/**
 * Бүтцийн контентын lint — `data:validate`-ийн дээгүүр, «утгагүй боловч
 * бүтэц нь зөв» алдааг барьж авна.
 *
 * Барьдаг алдаа (exit 1):
 *   · ruby-ийн уншилт кана биш (`{前|#1392580}` мэтийн эвдрэл)
 *   · `fg`-ээс фуригана хуулж авсан текст `ja`-тай таарахгүй байх
 *   · U+FFFD (mojibake), хоосон утга, давхардсан id
 *   · уншлагын пассаж/дүрмийн жишээ хоосон, сонсголын бичлэг гэмтсэн
 *
 * Анхааруулга (exit 0): давхардсан өгүүлбэр, жишээ үггүй ханз,
 *   сонсголын түвшин бүрийн хичээлийн тоо.
 *
 *   node scripts/lint-data.mjs [--strict]
 */
import { readFileSync, existsSync } from "node:fs";

const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const strict = process.argv.includes("--strict");

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const strip = (t) => String(t).replace(/\{([^|{}]+)\|([^}]+)\}/g, "$1");
const RUBY = /\{([^|{}]+)\|([^}]+)\}/g;
/** Уншилт нь кана (хирагана/катакана) + ー, ・, жижиг үсэг байх ёстой. */
const KANA_ONLY = /^[\u3041-\u3096\u30a1-\u30fa\u30fc\u30fb]+$/;

function checkFurigana(text, where) {
  if (typeof text !== "string") return;
  if (text.includes("\uFFFD")) err(`${where}: mojibake (U+FFFD)`);
  for (const m of text.matchAll(RUBY)) {
    const [, base, ruby] = m;
    if (!base.trim()) err(`${where}: хоосон ханз «${m[0]}»`);
    if (!ruby.trim()) err(`${where}: хоосон уншилт «${m[0]}»`);
    else if (!KANA_ONLY.test(ruby)) err(`${where}: уншилт кана биш «${m[0]}»`);
  }
}

function checkExamples(examples, where, { requireFg = false } = {}) {
  if (!Array.isArray(examples)) return;
  for (const [i, ex] of examples.entries()) {
    const at = `${where}[${i}]`;
    if (!ex || typeof ex !== "object") { err(`${at}: объект биш`); continue; }
    if (!ex.ja || !String(ex.ja).trim()) err(`${at}: ja хоосон`);
    if (requireFg && !ex.fg) warn(`${at}: fg байхгүй`);
    checkFurigana(ex.ja, `${at}.ja`);
    if (ex.fg) {
      checkFurigana(ex.fg, `${at}.fg`);
      if (strip(ex.fg) !== String(ex.ja)) {
        err(`${at}.fg: фуригана хуулсан текст ja-тай зөрчилдөж байна\n    fg→ ${strip(ex.fg)}\n    ja→ ${ex.ja}`);
      }
    }
    for (const k of ["mn", "en"]) {
      if (ex[k] !== undefined && (typeof ex[k] !== "string" || !ex[k].trim())) {
        err(`${at}.${k}: хоосон орчуулга`);
      }
    }
  }
}

/* ── Өөрөө шалгах: дүрмүүд эвдрэлийг үнэхээр барьж байгаа эсэх ── */
if (process.argv.includes("--self-test")) {
  const probes = [
    [() => checkFurigana("ホテルの{前|#1392580}で", "probe"), "id-уншилт"],
    [() => checkFurigana("{毎朝|まいあさ}に{起|お}きます。", "probe"), null],
    [() => checkFurigana("基本{的|teki}な", "probe"), "латин уншилт"],
    [() => checkFurigana("壊れた\uFFFDテキスト", "probe"), "mojibake"],
    [() => checkExamples([{ ja: "行きます。", fg: "{行|い}ます。" }], "probe"), "fg/ja зөрчил"],
    [() => checkExamples([{ ja: "行きます。", fg: "{行|い}きます。" }], "probe"), null],
  ];
  let failed = 0;
  for (const [run, expect] of probes) {
    errors.length = 0;
    run();
    const got = errors.length > 0;
    const ok = expect === null ? !got : got;
    if (!ok) {
      failed += 1;
      console.log(`✗ self-test: «${expect ?? "цэвэр текст"}» — ${got ? "алдаа гэж тэмдэглэсэн" : "алдаа алга"}`);
    }
  }
  errors.length = 0;
  console.log(failed ? `FAIL: self-test ${failed} тохиолдолд унав` : "OK: self-test 6/6");
  process.exit(failed ? 1 : 0);
}

/* ── Үгийн сан ── */
const seenIds = new Map();
const seenJa = new Map();
let vocabCount = 0;

for (const lv of LEVELS) {
  const file = `public/data/vocab/${lv.toLowerCase()}.json`;
  if (!existsSync(file)) { err(`${file}: файл байхгүй`); continue; }
  const list = read(file);
  vocabCount += list.length;
  for (const v of list) {
    const where = `${lv}/${v.id ?? v.w}`;
    if (!v.id) err(`${where}: id байхгүй`);
    else if (seenIds.has(v.id)) err(`${where}: id давхардсан (${seenIds.get(v.id)})`);
    else seenIds.set(v.id, where);
    if (!v.w || !v.r) err(`${where}: w/r хоосон`);
    if (v.r && !KANA_ONLY.test(v.r)) err(`${where}: r кана биш «${v.r}»`);
    if (!Array.isArray(v.mn) || v.mn.length === 0 || v.mn.every((m) => !String(m).trim())) {
      err(`${where}: mn утга хоосон`);
    }
    for (const m of v.mn ?? []) checkFurigana(m, `${where}.mn`);
    checkExamples(v.ex, `${where}.ex`);
    for (const ex of v.ex ?? []) {
      if (!ex?.ja) continue;
      const n = (seenJa.get(ex.ja) ?? 0) + 1;
      seenJa.set(ex.ja, n);
      if (n === 4) warn(`давхардсан өгүүлбэр (4+): ${ex.ja.slice(0, 40)}`);
    }
  }
}

/* ── Ханз ── */
let kanjiCount = 0;
/** Жишээ үггүй ханз — контентын цоорхой, алдаа биш. Түвшин тус бүрээр тоолно. */
let kanjiNoWords = 0;
const kanjiTotalByLevel = {};
const kanjiNoWordsByLevel = {};
for (const lv of LEVELS) {
  const file = `public/data/kanji/${lv.toLowerCase()}.json`;
  if (!existsSync(file)) { err(`${file}: файл байхгүй`); continue; }
  const list = read(file);
  kanjiCount += list.length;
  kanjiTotalByLevel[lv] = list.length;
  kanjiNoWordsByLevel[lv] = 0;
  for (const k of list) {
    const where = `${lv}/漢${k.k ?? "?"}`;
    if (!k.k) err(`${where}: k хоосон`);
    const words = k.w ?? [];
    if (!Array.isArray(words) || words.length === 0) {
      kanjiNoWords += 1;
      kanjiNoWordsByLevel[lv] += 1;
    }
    for (const w of words) {
      if (!w.w || !w.r) err(`${where}: w.w/w.r хоосон`);
      if (!w.mn || !String(w.mn).trim()) err(`${where}: «${w.w}» mn хоосон`);
    }
    for (const ex of k.ex ?? []) checkExamples([ex], `${where}.ex`);
  }
}

/* ── Дүрэм ── */
let grammarCount = 0;
for (const lv of LEVELS) {
  const file = `public/data/grammar/${lv.toLowerCase()}.json`;
  if (!existsSync(file)) { err(`${file}: файл байхгүй`); continue; }
  const list = read(file);
  grammarCount += list.length;
  for (const g of list) {
    const where = `${lv}/${g.id ?? g.p}`;
    if (!g.id || !g.p) err(`${where}: id/p хоосон`);
    if (!g.mn || !String(g.mn).trim()) err(`${where}: mn тайлбар хоосон`);
    checkExamples(g.ex, `${where}.ex`, { requireFg: true });
  }
}

/* ── Уншлага ── */
let readingCount = 0;
if (existsSync("content/reading.json")) {
  const list = read("content/reading.json");
  readingCount = list.length;
  for (const r of list) {
    const where = `reading/${r.id}`;
    if (!Array.isArray(r.body) || r.body.length === 0) err(`${where}: body хоосон`);
    for (const [i, p] of (r.body ?? []).entries()) {
      if (!String(p).trim()) err(`${where}.body[${i}]: хоосон мөр`);
      checkFurigana(p, `${where}.body[${i}]`);
    }
    for (const [i, q] of (r.questions ?? []).entries()) {
      const opts = q.opts ?? q.options;
      const answer = q.a ?? q.answer;
      if (!q.q || !String(q.q).trim()) err(`${where}.questions[${i}]: асуулт хоосон`);
      if (!Array.isArray(opts) || opts.length < 2) err(`${where}.questions[${i}]: сонголт 2-оос цөөн`);
      else if (opts.some((o) => !String(o).trim())) err(`${where}.questions[${i}]: хоосон сонголт`);
      if (answer !== undefined && (typeof answer !== "number" || answer < 0 || answer >= (opts?.length ?? 0))) {
        err(`${where}.questions[${i}]: зөв хариултын индекс буруу (${answer})`);
      }
    }
    for (const g of r.glossary ?? []) {
      if (!g.w || !g.r || !g.mn) err(`${where}.glossary: «${g.w ?? "?"}» дутуу талбартай`);
    }
  }
}

/* ── Сонсгол — апп-ын БОДИТ эх сурвалж: TTS хичээлийн сан ──
   `content/listening.json` нь хоосон хуучин файл тул түүнийг шалгах нь
   «сан хоосон» гэсэн хуурамч анхааруулга өгдөг байв. Апп нь
   `public/data/listening/lessons.json`-ийг уншдаг (`loadListeningLibrary`). */
let listeningCount = 0;
const listenByLevel = {};
const LISTEN_LIB = "public/data/listening/lessons.json";
if (!existsSync(LISTEN_LIB)) {
  warn(`${LISTEN_LIB}: файл байхгүй — npm run listening:build`);
} else {
  const lib = read(LISTEN_LIB);
  const lessons = Array.isArray(lib.lessons) ? lib.lessons : [];
  listeningCount = lessons.length;
  const listenIds = new Set();
  for (const [i, l] of lessons.entries()) {
    const where = `listen[${i}]/${l?.id ?? "?"}`;
    if (!l?.id || !/^listen-[a-z0-9-]+$/.test(String(l.id))) err(`${where}: id буруу`);
    else if (listenIds.has(l.id)) err(`${where}: id давхардсан`);
    else listenIds.add(l.id);
    if (!LEVELS.includes(l?.level)) err(`${where}: level N5–N1 биш (${l?.level})`);
    else listenByLevel[l.level] = (listenByLevel[l.level] ?? 0) + 1;
    if (!Array.isArray(l?.lines) || l.lines.length < 2) err(`${where}: lines 2-оос цөөн`);
    for (const [j, line] of (l?.lines ?? []).entries()) {
      if (!line?.jp || !String(line.jp).trim()) err(`${where}.lines[${j}]: jp хоосон`);
      checkFurigana(line?.jp, `${where}.lines[${j}].jp`);
      if (!line?.mn || !String(line.mn).trim()) err(`${where}.lines[${j}]: mn хоосон`);
    }
    const qs = Array.isArray(l?.questions) ? l.questions : [];
    if (qs.length < 2 || qs.length > 3) err(`${where}: questions 2–3 биш`);
    for (const [j, q] of qs.entries()) {
      if (!q?.q || !String(q.q).trim()) err(`${where}.questions[${j}]: q хоосон`);
      const opts = Array.isArray(q?.opts) ? q.opts : [];
      if (opts.length !== 3) err(`${where}.questions[${j}]: сонголт 3 биш`);
      if (opts.some((o) => !String(o).trim())) err(`${where}.questions[${j}]: хоосон сонголт`);
      if (!Number.isInteger(q?.a) || q.a < 0 || q.a >= opts.length) err(`${where}.questions[${j}]: a буруу`);
    }
    if (!Array.isArray(l?.vocab) || l.vocab.length === 0) err(`${where}: vocab хоосон`);
  }
  if (listeningCount === 0) warn("сонсголын сан хоосон (0 хичээл) — контентын цоорхой");
  for (const lv of LEVELS) {
    if ((listenByLevel[lv] ?? 0) === 0) warn(`${lv}: сонсголын хичээл байхгүй — контентын цоорхой`);
  }
}

if (kanjiNoWords) {
  /* Шалтгаан: эдгээр ханз нь ямар ч үгийн санд (vocab) тохирох үггүй —
     ихэвчлэн N1-ийн нэр, газар, ховор ханз. Кодоор нөхөх эх сурвалж байхгүй. */
  const split = LEVELS.filter((lv) => kanjiNoWordsByLevel[lv]).map((lv) =>
    `${lv} ${kanjiNoWordsByLevel[lv]}/${kanjiTotalByLevel[lv]}`);
  warn(`${kanjiNoWords}/${kanjiCount} ханз жишээ үггүй — ${split.join(", ")} (эх сурвалжид жишээ үг байхгүй)`);
}

/* ── N2 таамаг багц — схем, давхардсан сонголт, raw HTML, «N番» зөрчил ── */
const N2_WEIGHT = { 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.2, 5: 1.2, 6: 1.5, 7: 1.2, 8: 1.5, 9: 1.4, 10: 2.0, 11: 2.8, 12: 3.5, 13: 4.0, 14: 3.5, 15: 1.2 };
const RAW_HTML = /<\/?(?:u|b|i|br|table|thead|tbody|tr|td|th|span|div|p|strong|em)\b[^>]*>/i;
let n2Count = 0;
const N2_BANK = "src/data/exams/n2/questions.json";
if (existsSync(N2_BANK)) {
  const bank = read(N2_BANK);
  n2Count = bank.length;
  const ids = new Set();
  for (const [i, q] of bank.entries()) {
    const at = `n2[${i}]/${q.id ?? "?"}`;
    if (!q.id) err(`${at}: id хоосон`);
    else if (ids.has(q.id)) err(`${at}: id давхардсан`);
    else ids.add(q.id);
    if (q.jlptLevel !== "N2") err(`${at}: jlptLevel N2 биш`);
    if (q.section !== "lang" && q.section !== "reading") err(`${at}: section буруу`);
    if (!Number.isInteger(q.mondai) || !N2_WEIGHT[q.mondai]) err(`${at}: mondai буруу`);
    else if (q.weight !== N2_WEIGHT[q.mondai]) err(`${at}: жин mondai-тай таарахгүй`);
    if (!q.question || !String(q.question).trim()) err(`${at}: асуулт хоосон`);
    if (!Array.isArray(q.options) || q.options.length !== 4) err(`${at}: сонголт 4 биш`);
    else {
      const norm = q.options.map((o) => String(o).replace(/\s+/g, ""));
      if (new Set(norm).size !== norm.length) err(`${at}: давхардсан сонголт`);
      if (norm.some((o) => !o)) err(`${at}: хоосон сонголт`);
    }
    if (!Number.isInteger(q.correct) || q.correct < 1 || q.correct > 4) err(`${at}: correct 1..4 биш`);
    if (!q.explanation?.core || !String(q.explanation.core).trim()) err(`${at}: тайлбар хоосон`);
    if (RAW_HTML.test(JSON.stringify(q))) err(`${at}: raw HTML үлдсэн`);
    const bad = [...String(q.explanation?.core ?? "").matchAll(/([1-4])\s*番/g)].filter((m) => Number(m[1]) !== q.correct);
    if (bad.length) err(`${at}: тайлбарын «N番» хариулттай зөрчилдөж байна`);
    if (q.source !== "original-n2-pack") err(`${at}: эх сурвалжийн шошго буруу`);
    if (q.reviewStatus !== "pending_mn_review") err(`${at}: reviewStatus буруу`);
  }
  const manifestFile = "src/data/exams/n2/manifest.json";
  if (!existsSync(manifestFile)) err(`${manifestFile}: файл байхгүй`);
  else {
    const manifest = read(manifestFile);
    for (const p of manifest.packs ?? []) {
      if (!p.id || !Array.isArray(p.questionIds) || p.questionIds.length === 0) err(`n2 багц ${p.id ?? "?"}: асуултгүй`);
      for (const id of p.questionIds ?? []) if (!ids.has(id)) err(`n2 багц ${p.id}: банкид байхгүй id (${id})`);
    }
    for (const d of manifest.bootcamp ?? []) {
      for (const id of d.questionIds ?? []) if (!ids.has(id)) err(`n2 өдөр ${d.day}: банкид байхгүй id (${id})`);
    }
  }
}

/* ── Дүгнэлт ── */
const tally = (list) => {
  const map = new Map();
  for (const m of list) {
    const key = m.split(":").slice(1).join(":").trim().split(/[«(\n]/)[0].trim() || m;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map].sort((a, b) => b[1] - a[1]);
};

console.log(`vocab ${vocabCount} · kanji ${kanjiCount} · grammar ${grammarCount} · reading ${readingCount} · listening ${listeningCount} · n2 ${n2Count}`);
for (const [kind, n] of tally(warnings)) console.log(`⚠ ${n}× ${kind}`);
for (const [kind, n] of tally(errors)) console.log(`✗ ${n}× ${kind}`);
for (const w of warnings.slice(0, 5)) console.log(`   ⚠ ${w}`);
for (const e of errors.slice(0, 8)) console.log(`   ✗ ${e}`);

if (errors.length) {
  console.log(`\nFAIL: ${errors.length} алдаа, ${warnings.length} анхааруулга`);
  process.exit(1);
}
if (strict && warnings.length) {
  console.log(`\nFAIL (--strict): ${warnings.length} анхааруулга`);
  process.exit(1);
}
console.log(`\nOK: алдаа байхгүй, ${warnings.length} анхааруулга`);
