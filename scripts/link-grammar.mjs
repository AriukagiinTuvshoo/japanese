#!/usr/bin/env node
/**
 * Дүрмийн «Compare 〜…» холбоосыг эх сурвалжаас гаргаж хэрэглэнэ.
 * ------------------------------------------------------------------
 * OpenJLPT-ийн `notes` талбарт олон дүрэм өөр дүрмийг шууд нэрлэдэг
 * (жишээ: «Compare 〜かたがた … and 〜かたわら»). Энэ нь хүний бичсэн,
 * утга зүйн хувьд зөв холбоос — машинаар таамагласан холбоос биш.
 *
 *   1. `.cache/sources/openjlpt/data/json/grammar/*.json`-оос
 *      `〜X` дурдалтыг олж, тухайн дүрмийн ID-тай тааруулна;
 *   2. `content/grammar-links.json`-д `{ "<id>": ["<id>", …] }` бичнэ
 *      (build-data үүнийг `related`-тэй нэгтгэдэг тул rebuild-д тэсвэртэй);
 *   3. `public/data/grammar/*.json`-д шууд нэгтгэнэ.
 *
 * Ажиллуулах:
 *   npm run data:grammar-links
 *   node scripts/link-grammar.mjs --dry
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(
  process.env.GRAMMAR_SOURCE_DIR ??
    path.join(ROOT, ".cache/sources/openjlpt/data/json/grammar"),
);
const LINKS = path.join(ROOT, "content/grammar-links.json");
const DATA = path.join(ROOT, "public/data/grammar");
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];
const DRY = process.argv.includes("--dry");

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const strip = (pattern) => String(pattern ?? "").replace(/^〜/, "").trim();

if (!fs.existsSync(SRC)) {
  console.error(`✗ Эх сурвалж олдсонгүй: ${path.relative(ROOT, SRC)} — эхлээд npm run data:fetch`);
  process.exit(1);
}

const all = LEVELS.flatMap((lv) =>
  fs.existsSync(path.join(SRC, `${lv}.json`)) ? readJson(path.join(SRC, `${lv}.json`)) : [],
);
const byPattern = new Map();
for (const entry of all) {
  const key = strip(entry.pattern);
  if (key && entry.id) byPattern.set(key, entry.id);
}

/** `notes` доторх `〜X` дурдалтыг цуглуулна. */
function linksFor(entry) {
  const found = new Set();
  for (const match of String(entry.notes ?? "").matchAll(/〜([^\s、。,.;:()（）「」『』…]+)/g)) {
    const target = byPattern.get(match[1]);
    if (target && target !== entry.id) found.add(target);
  }
  return [...found];
}

const links = {};
let entries = 0;
let total = 0;
for (const entry of all) {
  const list = linksFor(entry);
  if (!list.length) continue;
  links[entry.id] = list;
  entries += 1;
  total += list.length;
}

const sorted = Object.fromEntries(Object.entries(links).sort(([a], [b]) => a.localeCompare(b)));
const report = `дүрэм: ${all.length}, холбоостой: ${entries}, холбоос: ${total}`;
console.log(report);

if (DRY) {
  console.log("--dry: файл бичээгүй");
  process.exit(0);
}

fs.writeFileSync(LINKS, JSON.stringify(sorted, null, 1).replace(/\n/g, "\r\n") + "\r\n", "utf8");
console.log(`✓ ${path.relative(ROOT, LINKS)}`);

let patched = 0;
for (const lv of LEVELS) {
  const file = path.join(DATA, `${lv}.json`);
  const rows = readJson(file);
  let changed = false;
  for (const row of rows) {
    const add = sorted[row.id] ?? [];
    if (!add.length) continue;
    const current = Array.isArray(row.related) ? row.related : [];
    const merged = [...new Set([...current, ...add])];
    if (merged.length !== current.length) {
      row.related = merged;
      patched += 1;
      changed = true;
    }
  }
  if (changed) fs.writeFileSync(file, `${JSON.stringify(rows)}\n`, "utf8");
}
console.log(`✓ public/data/grammar/** холбоос нэмсэн: ${patched}`);
