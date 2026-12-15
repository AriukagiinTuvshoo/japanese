#!/usr/bin/env node
/**
 * public/data/index/meta.json-ийг бодит төлөвтэй тааруулна.
 * ------------------------------------------------------------------
 *   · `sources` — `.cache/sources/sources.lock.json`-оос (data:fetch бичдэг)
 *     нэр, лиценз, татсан огноо, tar.gz-ийн sha256.
 *   · `content` — content/reading.json, content/listening.json,
 *     content/mn/terms.json болон public/data/kanji, grammar-аас тоолно.
 *
 * Ингэснээр бүх контентыг дахин бүтээхгүйгээр provenance, тоо бүрэн болно.
 * `npm run data:validate` нь эдгээрийг meta-тай тулгаж шалгадаг.
 *
 * Ажиллуулах: npm run data:meta
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildTimestamp } from "./lib/data-pipeline.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCK = path.resolve(
  process.env.DATA_SOURCES_LOCK ?? path.join(ROOT, ".cache/sources/sources.lock.json"),
);
const META = path.join(ROOT, "public/data/index/meta.json");
const CONTENT = path.join(ROOT, "content");
const DATA = path.join(ROOT, "public/data");
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];
const REQUIRED = ["openjlpt", "kanji-data", "kanjivg", "jmdict"];

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const isText = (value) => typeof value === "string" && value.trim() !== "";

if (!fs.existsSync(LOCK)) {
  console.error(`✗ Эх сурвалжийн бүртгэл олдсонгүй: ${path.relative(ROOT, LOCK)} — эхлээд npm run data:fetch`);
  process.exit(1);
}

const lock = readJson(LOCK);
const meta = readJson(META);

const sources = Object.values(lock).map((source) => ({
  id: source.id,
  name: source.name,
  url: source.homepage ?? source.url,
  license: source.license,
  note: source.note,
  retrievedAt: source.retrievedAt,
  sha256: source.sha256,
}));

for (const id of REQUIRED) {
  if (!sources.some((source) => source.id === id)) {
    console.error(`✗ sources.lock.json-д "${id}" дутуу — npm run data:fetch --force`);
    process.exit(1);
  }
}
for (const source of sources) {
  if (!/^[a-f0-9]{64}$/i.test(source.sha256 ?? "")) {
    console.error(`✗ ${source.id}: sha256 дутуу/буруу`);
    process.exit(1);
  }
}

const reading = readJson(path.join(CONTENT, "reading.json"));
const listening = readJson(path.join(CONTENT, "listening.json"));
const terms = readJson(path.join(CONTENT, "mn/terms.json"));
const grammarMn = readJson(path.join(CONTENT, "mn/grammar.json"));
const vocabByLevel = Object.fromEntries(
  LEVELS.map((lv) => [lv.toUpperCase(), readJson(path.join(DATA, `vocab/${lv}.json`))]),
);
const kanjiByLevel = Object.fromEntries(
  LEVELS.map((lv) => [lv.toUpperCase(), readJson(path.join(DATA, `kanji/${lv}.json`))]),
);
const grammarByLevel = Object.fromEntries(
  LEVELS.map((lv) => [lv.toUpperCase(), readJson(path.join(DATA, `grammar/${lv}.json`))]),
);
const vocab = Object.values(vocabByLevel).flat();
const kanji = Object.values(kanjiByLevel).flat();
const grammar = Object.values(grammarByLevel).flat();

const countBy = (list, key) => list.reduce((acc, item) => {
  const k = item[key] ?? "unknown";
  acc[k] = (acc[k] ?? 0) + 1;
  return acc;
}, {});
const vocabExamples = vocab.flatMap((item) => item.ex ?? []);
const grammarExamples = grammar.flatMap((item) => item.ex ?? []);
const translated = (list) => list.filter((e) => isText(e.mn)).length;
const vocabularyMq = countBy(vocab, "mq");
const kanjiMq = countBy(kanji, "mq");
const grammarWithMn = grammar.filter((item) => isText(item.mn)).length;
const grammarCurated = grammar.filter((item) => isText(grammarMn[item.p]?.m)).length;

const counts = {
  ...meta.counts,
  vocab: vocab.length,
  kanji: kanji.length,
  grammar: grammar.length,
  vocabMnCurated: vocabularyMq.curated ?? 0,
  vocabDraft: vocabularyMq.draft ?? 0,
  kanjiDraft: kanjiMq.draft ?? 0,
  vocabAuto: vocabularyMq.auto ?? 0,
  kanjiAuto: kanjiMq.auto ?? 0,
  grammarCurated,
  grammarAuto: grammarWithMn - grammarCurated,
  vocabExampleTotal: vocabExamples.length,
  vocabExampleMn: translated(vocabExamples),
  grammarExampleTotal: grammarExamples.length,
  grammarExampleMn: translated(grammarExamples),
  byLevel: {
    vocab: Object.fromEntries(Object.entries(vocabByLevel).map(([lv, list]) => [lv, list.length])),
    kanji: Object.fromEntries(Object.entries(kanjiByLevel).map(([lv, list]) => [lv, list.length])),
    grammar: Object.fromEntries(Object.entries(grammarByLevel).map(([lv, list]) => [lv, list.length])),
    vocabMn: Object.fromEntries(
      Object.entries(vocabByLevel).map(([lv, list]) => [lv, list.filter((item) => item.mq === "curated").length]),
    ),
  },
};

const content = {
  listeningLessons: Array.isArray(listening) ? listening.length : 0,
  readingPassages: Array.isArray(reading) ? reading.length : 0,
  grammarExplained: grammar.filter((entry) => isText(entry.mn)).length,
  kanjiMnemonics: kanji.filter((entry) => isText(entry.mn_mem)).length,
  glossaryTerms: Object.keys(terms).length,
};

const before = JSON.stringify(meta.content);
const beforeCounts = JSON.stringify(meta.counts);
meta.sources = sources;
meta.content = content;
meta.counts = counts;
// `builtAt` нь эх сурвалжаас хамаарах детерминистик огноо — buildTimestamp-тай ижил.
meta.builtAt = buildTimestamp(lock);
fs.writeFileSync(META, JSON.stringify(meta), "utf8");

console.log(`✓ meta.sources: ${sources.map((source) => `${source.id}@${source.sha256.slice(0, 12)}`).join(", ")}`);
console.log(`✓ meta.counts: ${beforeCounts === JSON.stringify(counts) ? "өөрчлөлтгүй" : `${beforeCounts} → ${JSON.stringify(counts)}`}`);
console.log(`✓ meta.content: ${before === JSON.stringify(content) ? "өөрчлөлтгүй" : `${before} → ${JSON.stringify(content)}`}`);
