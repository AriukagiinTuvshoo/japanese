#!/usr/bin/env node
/**
 * content/kanji-radicals.json-ийг ханзны өгөгдөлд хэрэглэнэ.
 * ------------------------------------------------------------------
 *   · content/mn/kanji.json   → `{ "日": { "n": … , "rad": "日" } }`
 *     (build-data.ts `rad: curated.rad ?? …`-ээр дамжуулан rebuild-д тэсвэртэй)
 *   · public/data/kanji/<lv>.json → `rad` талбар
 *
 * Зөвхөн радикалгүй ханзыг нөхнө; байгаа утгыг хөндөхгүй.
 * Ажиллуулах: npm run data:radicals
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAP_FILE = path.join(ROOT, "content/kanji-radicals.json");
const CURATED = path.join(ROOT, "content/mn/kanji.json");
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];

if (!fs.existsSync(MAP_FILE)) {
  console.error("✗ content/kanji-radicals.json олдсонгүй — эхлээд npm run data:radicals:export");
  process.exit(1);
}

const radicals = JSON.parse(fs.readFileSync(MAP_FILE, "utf8"));
const curated = JSON.parse(fs.readFileSync(CURATED, "utf8"));

/** Радикал нь нэг ханз байх ёстой; англи нэрээр үлдсэнийг солино. */
const isRadChar = (value) =>
  typeof value === "string" && /^[\u2E80-\u2FFF\u3400-\u9FFF\uF900-\uFAFF]$/u.test(value);

let dataFilled = 0;
let curatedFilled = 0;
const touchedFiles = [];

for (const lv of LEVELS) {
  const file = path.join(ROOT, `public/data/kanji/${lv}.json`);
  const entries = JSON.parse(fs.readFileSync(file, "utf8"));
  let changed = false;
  for (const entry of entries) {
    if (isRadChar(entry.rad) || !radicals[entry.k]) continue;
    entry.rad = radicals[entry.k];
    dataFilled += 1;
    changed = true;
    if (!curated[entry.k]) curated[entry.k] = {};
    if (!isRadChar(curated[entry.k].rad)) {
      curated[entry.k].rad = radicals[entry.k];
      curatedFilled += 1;
    }
  }
  if (changed) {
    fs.writeFileSync(file, `${JSON.stringify(entries)}\n`, "utf8");
    touchedFiles.push(`kanji/${lv}.json`);
  }
}

const curatedSorted = Object.fromEntries(
  Object.entries(curated).sort(([a], [b]) => a.localeCompare(b, "ja")),
);
fs.writeFileSync(CURATED, `${JSON.stringify(curatedSorted, null, 1).replace(/\n/g, "\r\n")}`, "utf8");

console.log(`radical нөхсөн: public/data ${dataFilled}, content/mn/kanji.json ${curatedFilled}`);
console.log(`✓ шинэчлэгдсэн: ${touchedFiles.join(", ") || "—"}`);
