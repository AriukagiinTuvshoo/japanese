#!/usr/bin/env node
/**
 * Түвшний бүрхүүлийн зураг — түвшин × төрөл бүрийн бодит контентын тоо,
 * JLPT-ийн ердийн хэмжээтэй харьцуулсан хувь.
 *
 * Зорилго: «бэлэн үү?» гэсэн асуултыг таамаглалаар биш, тоогоор хариулах.
 * Жишиг тоонууд нь ойролцоо (шалгалтын албан ёсны жагсаалт биш) тул
 * зөвхөн чиглэл харуулах зорилготой — 100% бол «хангалттай» гэсэн үг биш.
 *
 *   node scripts/coverage.mjs            # хүснэгт
 *   node scripts/coverage.mjs --json     # stdout руу JSON
 *   node scripts/coverage.mjs --write    # public/data/coverage.json (апп-ийн coverage хуудас)
 *   node scripts/coverage.mjs --check    # файл хуучирсан бол exit 1 (CI)
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public/data/coverage.json");
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const KINDS = ["vocab", "kanji", "grammar", "reading", "listening"];
/** Ойролцоо жишиг: [үг, ханз, дүрэм, уншлага, сонсгол] */
const TARGET = {
  N5: [800, 100, 80, 8, 8],
  N4: [1500, 300, 130, 10, 10],
  N3: [3700, 650, 200, 12, 12],
  N2: [6000, 1000, 250, 12, 12],
  N1: [10000, 2000, 300, 12, 12],
};
const read = (p) => JSON.parse(readFileSync(p, "utf8"));

const counts = Object.fromEntries(LEVELS.map((l) => [l, Object.fromEntries(KINDS.map((k) => [k, 0]))]));

for (const lv of LEVELS) {
  const lower = lv.toLowerCase();
  counts[lv].vocab = read(`public/data/vocab/${lower}.json`).length;
  counts[lv].kanji = read(`public/data/kanji/${lower}.json`).length;
  counts[lv].grammar = read(`public/data/grammar/${lower}.json`).length;
}

for (const r of read("content/reading.json")) counts[r.level] && (counts[r.level].reading += 1);
for (const l of read("content/listening.json")) counts[l.level] && (counts[l.level].listening += 1);

const pct = (n, t) => (t ? Math.min(999, Math.round((n / t) * 100)) : 0);

const coverage = Object.fromEntries(
  LEVELS.map((l) => [l, Object.fromEntries(KINDS.map((k, i) => [k, pct(counts[l][k], TARGET[l][i])]))]),
);

const gaps = [];
for (const lv of LEVELS) {
  KINDS.forEach((k, i) => {
    const p = pct(counts[lv][k], TARGET[lv][i]);
    if (p < 50) gaps.push({ level: lv, kind: k, count: counts[lv][k], target: TARGET[lv][i], pct: p });
  });
}

/* `generatedAt`-ыг зориуд оруулаагүй — файл deterministic байж `--check` ажиллана. */
const snapshot = () => ({ version: 1, target: TARGET, counts, coverage, gaps });
const serialized = () => `${JSON.stringify(snapshot(), null, 2)}\n`;

if (process.argv.includes("--write")) {
  writeFileSync(OUT, serialized(), "utf8");
  console.log(`✓ coverage snapshot → ${path.relative(ROOT, OUT)} (${gaps.length} цоорхой)`);
} else if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(OUT, "utf8");
  } catch {
    console.error(`✗ ${path.relative(ROOT, OUT)} байхгүй — \`npm run data:coverage:write\``);
    process.exitCode = 1;
  }
  if (current && current !== serialized()) {
    console.error(`✗ ${path.relative(ROOT, OUT)} хуучирсан — \`npm run data:coverage:write\` ажиллуулна уу`);
    process.exitCode = 1;
  } else if (current) {
    console.log(`OK: coverage snapshot шинэ (${gaps.length} цоорхой)`);
  }
} else if (process.argv.includes("--json")) {
  console.log(JSON.stringify(snapshot(), null, 2));
} else {
  console.log("түвшин  үг            ханз          дүрэм         уншлага       сонсгол");
  for (const lv of LEVELS) {
    const cells = KINDS.map((k, i) => {
      const n = counts[lv][k];
      const t = TARGET[lv][i];
      const p = pct(n, t);
      const mark = p >= 90 ? "✓" : p >= 50 ? "~" : "!";
      return `${String(n).padStart(5)}/${String(t).padEnd(5)} ${String(p).padStart(3)}% ${mark}`;
    });
    console.log(`${lv.padEnd(6)} ${cells.join("  ")}`);
  }
  console.log("\n✓ ≥90% · ~ 50–89% · ! <50%");
  console.log(`Хамгийн том цоорхой (${gaps.length}): ${gaps.slice(0, 10).map((g) => `${g.level} ${g.kind} ${g.pct}%`).join(" · ")}`);
}
