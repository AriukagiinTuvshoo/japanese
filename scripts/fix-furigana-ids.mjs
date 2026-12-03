#!/usr/bin/env node
/**
 * Фуригана засвар: `{前|#1392580}` — уншлагын оронд Tatoeba өгүүлбэрийн ID
 * орсон эвдрэлийг цэвэрлэнэ.
 *
 * Дүрэм:
 *   1. `{X|#123456}` → үгийн сан дахь X-ийн уншилт (`w` → `r`) цор ганц бол
 *      `{X|уншлага}` болгож сэргээнэ.
 *   2. Уншилт олдохгүй/олон янз байвал ruby-г бүрмөсөн хасч `X` болгоно —
 *      хуурамч уншилт зохиохгүй.
 *
 * Зөвхөн `public/data/vocab/n*.json`-ыг, зөвхөн `ex[].fg` талбарыг хөндөнө.
 * Форматыг (minified JSON, талбарын дараалал) хэвээр хадгална.
 *
 *   node scripts/fix-furigana-ids.mjs [--dry]
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const LEVELS = ["n5", "n4", "n3", "n2", "n1"];
const dry = process.argv.includes("--dry");
const BAD = /\{([^|{}]+)\|#\d+\}/g;

const files = LEVELS.map((l) => `public/data/vocab/${l}.json`).filter(existsSync);

/** w → уншилтуудын олонлог */
const readings = new Map();
const docs = new Map();
for (const f of files) {
  const data = JSON.parse(readFileSync(f, "utf8"));
  docs.set(f, data);
  for (const v of data) {
    if (!v?.w || !v?.r) continue;
    if (!readings.has(v.w)) readings.set(v.w, new Set());
    readings.get(v.w).add(v.r);
  }
}

let fixed = 0;
let dropped = 0;
const droppedTokens = new Set();

for (const [f, data] of docs) {
  let changed = false;
  for (const v of data) {
    for (const ex of v.ex ?? []) {
      if (typeof ex.fg !== "string" || !ex.fg.includes("|#")) continue;
      ex.fg = ex.fg.replace(BAD, (whole, base) => {
        const set = readings.get(base);
        if (set && set.size === 1) {
          fixed++;
          changed = true;
          return `{${base}|${[...set][0]}}`;
        }
        dropped++;
        droppedTokens.add(base);
        changed = true;
        return base;
      });
    }
  }
  if (changed && !dry) writeFileSync(f, JSON.stringify(data));
}

console.log(`${dry ? "[dry] " : ""}сэргээсэн: ${fixed} · ruby хасcан: ${dropped}`);
if (droppedTokens.size) console.log(`уншилт олдоогүй токен (${droppedTokens.size}): ${[...droppedTokens].join(" ")}`);

// Үлдэгдэл шалгах
for (const f of files) {
  const txt = readFileSync(f, "utf8");
  const left = txt.match(/\|[#]\d+/g);
  if (left) console.log(`⚠ ${f}: ${left.length} эвдрэл үлдсэн`);
}
