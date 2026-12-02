#!/usr/bin/env node
/**
 * Монгол утгын давхардсан сегментийг арилгана (`X; X; Y` → `X; Y`).
 *
 * Аудит r12: machine/draft утгуудад яг ижил сегмент 2–3 удаа давтагдсан
 * (374 үг, 126 ханз) — утга нэмэхгүй, зөвхөн жагсаалтыг уртасгаж байсан.
 * Зөвхөн **яг ижил** (case-insensitive) сегментийг хасна; ойролцоо утгыг
 * хөндөхгүй.
 *
 *   node scripts/dedupe-mn-glosses.mjs [--dry]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];
const dry = process.argv.includes("--dry");

const files = {
  machineVocab: "content/mn/machine/vocab.json",
  machineKanji: "content/mn/machine/kanji.json",
  draftVocab: "content/mn/vocab-draft.json",
  draftKanji: "content/mn/kanji-draft.json",
  curatedKanji: "content/mn/kanji.json",
};

const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const write = (p, v) => fs.writeFileSync(path.join(ROOT, p), JSON.stringify(v, null, 1) + "\n", "utf8");

function dedupe(gloss) {
  const parts = String(gloss ?? "").split(/[;；]/).map((s) => s.trim()).filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const part of parts) {
    const key = part.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(part);
  }
  return out.join("; ");
}

let total = 0;
const perFile = {};

function dedupeMap(label, value, apply) {
  let changed = 0;
  for (const key of Object.keys(value)) {
    const before = value[key];
    if (typeof before !== "string") continue;
    const after = dedupe(before);
    if (after !== before) {
      changed++;
      if (apply) value[key] = after;
    }
  }
  perFile[label] = changed;
  total += changed;
  return value;
}

const machineVocab = dedupeMap("machine/vocab", read(files.machineVocab));
const machineKanji = dedupeMap("machine/kanji", read(files.machineKanji));
const draftVocab = dedupeMap("vocab-draft", read(files.draftVocab));
const draftKanji = dedupeMap("kanji-draft", read(files.draftKanji));
const curatedKanji = read(files.curatedKanji);
let curatedChanged = 0;
for (const [key, entry] of Object.entries(curatedKanji)) {
  if (!entry || typeof entry.m !== "string") continue;
  const after = dedupe(entry.m);
  if (after !== entry.m) {
    curatedChanged++;
    if (!dry) entry.m = after;
  }
}
perFile["curated/kanji .m"] = curatedChanged;
total += curatedChanged;

/* public/data — mn массивын мөр бүр */
let publicChanged = 0;
for (const dir of ["vocab", "kanji"]) {
  for (const lv of LEVELS) {
    const file = path.join(ROOT, "public/data", dir, `${lv}.json`);
    if (!fs.existsSync(file)) continue;
    const list = JSON.parse(fs.readFileSync(file, "utf8"));
    let changed = false;
    for (const item of list) {
      if (!Array.isArray(item.mn)) continue;
      const next = item.mn.map((m) => dedupe(m));
      if (next.join("\u0000") !== item.mn.join("\u0000")) {
        publicChanged++;
        changed = true;
        if (!dry) item.mn = next;
      }
    }
    if (changed && !dry) fs.writeFileSync(file, JSON.stringify(list));
  }
}
perFile["public/data mn"] = publicChanged;
total += publicChanged;

if (!dry) {
  write(files.machineVocab, machineVocab);
  write(files.machineKanji, machineKanji);
  write(files.draftVocab, draftVocab);
  write(files.draftKanji, draftKanji);
  write(files.curatedKanji, curatedKanji);
}

const label = dry ? "[dry]" : "Хийгдлээ:";
console.log(`${label} нийт ${total} утгаас давхардал арилав.`);
for (const [k, v] of Object.entries(perFile)) console.log(`  ${k}: ${v}`);
