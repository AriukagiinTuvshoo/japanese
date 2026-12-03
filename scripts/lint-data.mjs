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
 * Анхааруулга (exit 0): давхардсан өгүүлбэр, хоосон сонсголын сан.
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
/** Жишээ үггүй ханз — контентын цоорхой, алдаа биш. */
let kanjiNoWords = 0;
for (const lv of LEVELS) {
  const file = `public/data/kanji/${lv.toLowerCase()}.json`;
  if (!existsSync(file)) { err(`${file}: файл байхгүй`); continue; }
  const list = read(file);
  kanjiCount += list.length;
  for (const k of list) {
    const where = `${lv}/漢${k.k ?? "?"}`;
    if (!k.k) err(`${where}: k хоосон`);
    const words = k.w ?? [];
    if (!Array.isArray(words) || words.length === 0) kanjiNoWords += 1;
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

/* ── Сонсгол ── */
let listeningCount = 0;
if (existsSync("content/listening.json")) {
  const list = read("content/listening.json");
  listeningCount = list.length;
  for (const l of list) {
    const where = `listening/${l.id}`;
    if (!Array.isArray(l.transcript) || l.transcript.length === 0) err(`${where}: transcript хоосон`);
    for (const [i, t] of (l.transcript ?? []).entries()) {
      if (!t.ja || !String(t.ja).trim()) err(`${where}.transcript[${i}]: ja хоосон`);
      checkFurigana(t.ja, `${where}.transcript[${i}].ja`);
    }
  }
  if (list.length === 0) warn("сонсголын сан хоосон (0 хичээл) — контентын цоорхой");
}

if (kanjiNoWords) warn(`${kanjiNoWords}/${kanjiCount} ханз жишээ үггүй (контентын цоорхой)`);

/* ── Дүгнэлт ── */
const tally = (list) => {
  const map = new Map();
  for (const m of list) {
    const key = m.split(":").slice(1).join(":").trim().split(/[«(\n]/)[0].trim() || m;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map].sort((a, b) => b[1] - a[1]);
};

console.log(`vocab ${vocabCount} · kanji ${kanjiCount} · grammar ${grammarCount} · reading ${readingCount} · listening ${listeningCount}`);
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
