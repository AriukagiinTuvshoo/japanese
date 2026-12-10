#!/usr/bin/env node
/**
 * ЖИШЭЭ ӨГҮҮЛБЭРИЙН ДАВТАГДАЛ БА ФУРИГАНА — БАРИМТАТАЙ ЗАСВАР.
 * ------------------------------------------------------------------
 * `npm run data:build` нь `public/data/{vocab,grammar}/*.json`-ыг эх
 * сурвалжаас (`content/`) БҮТЭН дахин үүсгэдэг тул гараар хийсэн `fg`
 * нөхөлт, давхардсан өгүүлбэрийн цэвэрлэлт буцаж унадаг.
 *
 * Энэ скрипт нь тэдгээр засварыг ДЕТЕРМИНИСТИК дүрмээр дахин тавьж,
 * `data:build`-ийн дараа автоматаар ажиллана. Дүрэм тогтмол тул дахин
 * ажиллуулахад ямар ч өөрчлөлт гарахгүй (idempotent).
 *
 * Дүрэм:
 *   1. `ex.fg` байхгүй бөгөөд өгүүлбэрт ханз байхгүй бол `fg = ja`.
 *      (Кана өгүүлбэрт фуригана хэрэггүй — lint «fg дутуу» гэж анхааруулдаг.)
 *   2. Нэг өгүүлбэр 4+ үгэнд давтагдвал эхний 3-д нь үлдээж, бусад үгээс
 *      хасна. Үг бүр дор хаяж нэг жишээтэй үлдэнэ.
 *
 * Файл тус бүрийн одоогийн формат (compact/indent, LF/CRLF, төгсгөлийн
 * newline) хэвээр хадгалагдана.
 *
 *   node scripts/fix-examples.mjs --dry   # зөвхөн тайлан
 */
import fs from "node:fs";

const LEVELS = ["n5", "n4", "n3", "n2", "n1"];
const KANJI = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆]/;
const KEEP_COPIES = 3;
const DRY = process.argv.includes("--dry");

/** Одоогийн текстийн формат — индент, мөр таслалт, төгсгөлийн newline. */
function detectFormat(raw, data) {
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const norm = raw.replace(/\r\n/g, "\n");
  const trailing = norm.endsWith("\n");
  const body = trailing ? norm.slice(0, -1) : norm;
  for (const indent of [null, 1, 2, 4]) {
    if (JSON.stringify(data, null, indent) === body) return { eol, trailing, indent };
  }
  throw new Error("файлын формат танигдсангүй");
}

function serialize(data, fmt) {
  const json = JSON.stringify(data, null, fmt.indent) + (fmt.trailing ? "\n" : "");
  return fmt.eol === "\r\n" ? json.replace(/\n/g, "\r\n") : json;
}

/* ── 1. Дүрмийн жишээний фуригана ── */
let fgFilled = 0;
for (const lv of LEVELS) {
  const p = `public/data/grammar/${lv}.json`;
  const raw = fs.readFileSync(p, "utf8");
  const list = JSON.parse(raw);
  const fmt = detectFormat(raw, list);
  let changed = 0;
  for (const g of list) {
    for (const ex of g.ex ?? []) {
      if (ex.fg || !ex.ja) continue;
      if (KANJI.test(ex.ja)) continue; // ханзтай бол уншилтыг таамаглахгүй
      ex.fg = ex.ja;
      changed += 1;
    }
  }
  fgFilled += changed;
  if (changed && !DRY) fs.writeFileSync(p, serialize(list, fmt), "utf8");
}

/* ── 2. 4+ үгэнд давхардсан жишээ өгүүлбэр ── */
const vocab = LEVELS.map((lv) => ({ lv, p: `public/data/vocab/${lv}.json` }));
const files = vocab.map(({ lv, p }) => {
  const raw = fs.readFileSync(p, "utf8");
  const list = JSON.parse(raw);
  return { lv, p, list, fmt: detectFormat(raw, list) };
});

const occurrences = new Map(); // ja → [{file, entry, index}]
for (const f of files) {
  for (const v of f.list) {
    for (const [i, ex] of (v.ex ?? []).entries()) {
      if (!ex?.ja) continue;
      const list = occurrences.get(ex.ja) ?? [];
      list.push({ file: f, v, i });
      occurrences.set(ex.ja, list);
    }
  }
}

/* Үг → хасах өгүүлбэрүүд. Индексээр биш, текстээр тул давхардсан
   байрлал хөдлөхөд алдаа гарахгүй. */
const drops = new Map();
for (const [ja, list] of occurrences) {
  if (list.length <= KEEP_COPIES) continue;
  for (const hit of list.slice(KEEP_COPIES)) {
    const set = drops.get(hit.v) ?? new Set();
    set.add(ja);
    drops.set(hit.v, set);
  }
}

let dropped = 0;
for (const [v, set] of drops) {
  const next = (v.ex ?? []).filter((e) => !set.has(e.ja));
  /* Үгийг жишээгүй болгож болохгүй. */
  if (!next.length) continue;
  dropped += (v.ex ?? []).length - next.length;
  v.ex = next;
}
for (const f of files) {
  if (!DRY) fs.writeFileSync(f.p, serialize(f.list, f.fmt), "utf8");
}

console.log(`fg нөхсөн: ${fgFilled} · давхардсан жишээ хассан: ${dropped}`);
if (DRY) console.log("(dry run — файл бичээгүй)");
