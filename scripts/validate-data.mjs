// public/data/** болон content/mn/*-draft.json-ийн бүтэн байдлыг шалгана.
// Ажиллуулах: npm run data:validate
// Алдаа гарвал exit code 1 буцаана. Анхааруулга нь зөвхөн мэдээлэл.
//
// Release gate:
//   - JSON parse болон schema;
//   - vocab/kanji/grammar ID, character давхцал;
//   - заавал байх талбарууд, level/tier/mq утгууд;
//   - example-ийн ja/en/fg/mn формат;
//   - kanji ↔ vocab, grammar related, search index reference;
//   - machine орчуулгын stable ID/character key;
//   - meta counts болон content counts;
//   - source attribution + sha256 version metadata.
//
// Warning:
//   - source-д байхгүй тул furigana/radical/reading дутуу зэрэг чанарын
//     цоорхой. Эдгээрийг threshold-тойгоор тусад нь мэдээлнэ.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseReviewStore, validateReviewStore } from "./lib/mn-review.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.resolve(process.env.DATA_DIR ?? path.join(ROOT, "public/data"));
const MN = path.resolve(process.env.DATA_MN_DIR ?? path.join(ROOT, "content/mn"));
const CONTENT = path.resolve(process.env.DATA_CONTENT_DIR ?? path.join(ROOT, "content"));
const I18N = path.resolve(process.env.DATA_I18N_FILE ?? path.join(ROOT, "src/lib/i18n.ts"));
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const LEVEL_SET = new Set(LEVELS);
const REQUIRED_SOURCE_IDS = ["openjlpt", "kanji-data", "kanjivg", "jmdict"];
const VOCAB_TIERS = new Set(["jlpt", "ext-example", "ext-frequency"]);
const MQ = new Set(["none", "draft", "curated", "auto", "derived"]);
const CYRILLIC = /[\u0400-\u04FF]/;
const KANJI = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆]/;
const LATIN = /[A-Za-z]/;
const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isNonEmptyString = (value) => typeof value === "string" && value.trim() !== "";
const isStringArray = (value) =>
  Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);
const isLevel = (value) => LEVEL_SET.has(value);
const rel = (file) => path.relative(ROOT, file);

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    err(`JSON уншиж чадсангүй: ${rel(file)} (${e.message})`);
    return null;
  }
}

function checkStringArray(value, where, { required = true } = {}) {
  if (value == null) {
    if (required) err(`${where}: байхгүй`);
    return;
  }
  if (!Array.isArray(value)) {
    err(`${where}: массив байх ёстой`);
    return;
  }
  value.forEach((item, index) => {
    if (!isNonEmptyString(item)) err(`${where}[${index}]: хоосон бус string байх ёстой`);
  });
}

/** `{漢字|かんじ}` furigana markup-ийн бүтцийг шалгана. */
function validFurigana(value) {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string") return false;
  const stripped = value.replace(/\{[^{}|]+\|[^{}|]+\}/g, "");
  return !/[{}|]/.test(stripped) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value);
}

function checkExample(example, where) {
  if (!isPlainObject(example)) {
    err(`${where}: object байх ёстой`);
    return;
  }
  if (!isNonEmptyString(example.ja)) err(`${where}.ja: хоосон`);
  if (!isNonEmptyString(example.en)) err(`${where}.en: хоосон`);
  if (example.fg != null && !validFurigana(example.fg)) {
    err(`${where}.fg: буруу furigana формат`);
  }
  if (example.mn != null && !isNonEmptyString(example.mn)) {
    err(`${where}.mn: хоосон эсвэл string биш`);
  }
  if (example.ts != null && !Number.isFinite(example.ts)) {
    err(`${where}.ts: тоо байх ёстой`);
  }
}

function checkMnArray(value, where, mq) {
  if (value == null) {
    if (mq !== "none") err(`${where}: mn байхгүй боловч mq=${mq}`);
    return [];
  }
  if (!Array.isArray(value)) {
    err(`${where}: mn массив биш`);
    return [];
  }
  if (mq !== "none" && value.length === 0) err(`${where}: mq=${mq} боловч mn хоосон`);
  if (mq === "none" && value.length > 0) err(`${where}: mq=none боловч mn утгатай`);
  value.forEach((gloss, index) => {
    if (!isNonEmptyString(gloss) || gloss.trim() === "-") {
      err(`${where}.mn[${index}]: хоосон/"-" монгол утга`);
    } else if (!CYRILLIC.test(gloss)) {
      warn(`${where}.mn[${index}]: монгол утга кирилл биш: "${gloss}"`);
    }
  });
  return value;
}

const meta = readJson(path.join(DATA, "index/meta.json"));
const search = readJson(path.join(DATA, "index/search.json"));
const vocabDraft = readJson(path.join(MN, "vocab-draft.json")) ?? {};
const kanjiDraft = readJson(path.join(MN, "kanji-draft.json")) ?? {};
const machineVocab = readJson(path.join(MN, "machine/vocab.json")) ?? {};
const machineKanji = readJson(path.join(MN, "machine/kanji.json")) ?? {};
const machineGrammar = readJson(path.join(MN, "machine/grammar.json")) ?? {};
const machineVex = readJson(path.join(MN, "machine/vex.json")) ?? {};
const machineGex = readJson(path.join(MN, "machine/gex.json")) ?? {};

if (!meta) err("index/meta.json байхгүй");
for (const [label, value] of [
  ["vocab-draft.json", vocabDraft],
  ["kanji-draft.json", kanjiDraft],
  ["machine/vocab.json", machineVocab],
  ["machine/kanji.json", machineKanji],
  ["machine/grammar.json", machineGrammar],
  ["machine/vex.json", machineVex],
  ["machine/gex.json", machineGex],
]) {
  if (!isPlainObject(value)) err(`${label}: root object байх ёстой`);
}

// --- Vocabulary ---------------------------------------------------------------
const allVocab = [];
const vocabIds = new Set();
for (const lv of LEVELS) {
  const lower = lv.toLowerCase();
  const arr = readJson(path.join(DATA, `vocab/${lower}.json`));
  if (!Array.isArray(arr)) {
    err(`vocab/${lower}.json массив биш`);
    continue;
  }
  if (meta && meta.counts?.byLevel?.vocab?.[lv] !== arr.length) {
    err(`vocab ${lv}: файл ${arr.length} ≠ meta ${meta.counts?.byLevel?.vocab?.[lv]}`);
  }
  arr.forEach((entry, index) => {
    const where = `vocab/${lower}[${index}] ${entry?.w ?? "?"}`;
    if (!isPlainObject(entry)) {
      err(`${where}: object биш`);
      return;
    }
    if (!isNonEmptyString(entry.id)) err(`${where}: id байхгүй`);
    else if (vocabIds.has(entry.id)) err(`${where}: id давхардсан (${entry.id})`);
    else vocabIds.add(entry.id);
    if (!isNonEmptyString(entry.w)) err(`${where}: w байхгүй`);
    if (!isNonEmptyString(entry.r)) err(`${where}: r (уншлага) байхгүй`);
    if (!isStringArray(entry.en)) err(`${where}: en (англи утга) хоосон`);
    if (!Array.isArray(entry.kd) || !entry.kd.every((ch) => isNonEmptyString(ch) && [...ch].length === 1)) {
      err(`${where}: kd нь нэг тэмдэгтийн string[] байх ёстой`);
    }
    if (entry.lvl !== lv) err(`${where}: lvl=${entry.lvl}, файл=${lv}`);
    if (!VOCAB_TIERS.has(entry.tier)) err(`${where}: tier буруу (${entry.tier})`);
    if (!MQ.has(entry.mq)) err(`${where}: mq буруу (${entry.mq})`);
    if (!isNonEmptyString(entry.src)) err(`${where}: src байхгүй`);
    if (!isNonEmptyString(entry.sid)) err(`${where}: sid байхгүй`);
    if (entry.pos != null && !Array.isArray(entry.pos)) err(`${where}: pos массив биш`);
    checkMnArray(entry.mn, where, entry.mq);
    if (!Array.isArray(entry.ex)) err(`${where}: ex массив биш`);
    else entry.ex.forEach((ex, exIndex) => checkExample(ex, `${where}.ex[${exIndex}]`));
    allVocab.push(entry);
  });
}
if (meta && meta.counts?.vocab !== allVocab.length) err(`vocab нийт ${allVocab.length} ≠ meta ${meta.counts?.vocab}`);

// --- Mongolian review store -------------------------------------------------
let reviewStore = { version: 1, records: {} };
try {
  reviewStore = parseReviewStore(
    fs.readFileSync(path.join(MN, "reviews.json"), "utf8"),
    "content/mn/reviews.json",
  );
} catch (error) {
  err(error.message);
}
const reviewResult = validateReviewStore(
  reviewStore.records,
  new Map(allVocab.map((entry) => [entry.id, entry])),
);
for (const issue of reviewResult.issues) err(issue);

// Драфт тооцоо (mq=draft) ба драфт JSON-ий тохирол
const draftVocab = allVocab.filter((e) => e.mq === "draft");
if (meta && meta.counts?.vocabDraft !== draftVocab.length) {
  err(`vocabDraft: meta ${meta.counts?.vocabDraft} ≠ mq=draft ${draftVocab.length}`);
}
if (isPlainObject(vocabDraft) && Object.keys(vocabDraft).length !== draftVocab.length) {
  warn(`vocab-draft.json (${Object.keys(vocabDraft).length}) ≠ mq=draft (${draftVocab.length}); apply-mn-drafts-г ажиллуулна уу`);
}
for (const entry of draftVocab) {
  const key = `${entry.w}|${entry.r}`;
  const draft = vocabDraft[key] ?? vocabDraft[entry.w];
  if (draft === undefined) {
    warn(`vocab-draft.json-д байхгүй: ${key}`);
    continue;
  }
  if ((entry.mn ?? [])[0] !== draft) warn(`драфт зөрүү ${key}: data="${entry.mn?.[0]}" draft="${draft}"`);
}

// --- Kanji ---------------------------------------------------------------------
const allKanji = [];
const kanjiSet = new Set();
for (const lv of LEVELS) {
  const lower = lv.toLowerCase();
  const arr = readJson(path.join(DATA, `kanji/${lower}.json`));
  if (!Array.isArray(arr)) {
    err(`kanji/${lower}.json массив биш`);
    continue;
  }
  if (meta && meta.counts?.byLevel?.kanji?.[lv] !== arr.length) {
    err(`kanji ${lv}: файл ${arr.length} ≠ meta ${meta.counts?.byLevel?.kanji?.[lv]}`);
  }
  arr.forEach((entry, index) => {
    const where = `kanji/${lower}[${index}] ${entry?.k ?? "?"}`;
    if (!isPlainObject(entry)) {
      err(`${where}: object биш`);
      return;
    }
    if (!isNonEmptyString(entry.k) || [...entry.k].length !== 1) {
      err(`${where}: k нь нэг тэмдэгт байх ёстой`);
    } else if (kanjiSet.has(entry.k)) {
      err(`${where}: kanji давхардсан (${entry.k})`);
    } else {
      kanjiSet.add(entry.k);
    }
    if (entry.lvl !== lv) err(`${where}: lvl=${entry.lvl}, файл=${lv}`);
    if (!MQ.has(entry.mq)) err(`${where}: mq буруу (${entry.mq})`);
    if (!isNonEmptyString(entry.src)) err(`${where}: src байхгүй`);
    if (!isNonEmptyString(entry.sid)) err(`${where}: sid байхгүй`);
    if (entry.s != null && !Number.isFinite(entry.s)) err(`${where}: s тоо биш`);
    if (entry.g != null && !Number.isFinite(entry.g)) err(`${where}: g тоо биш`);
    if (entry.f != null && !Number.isFinite(entry.f)) err(`${where}: f тоо биш`);
    if (!Array.isArray(entry.en) || !entry.en.every(isNonEmptyString)) {
      warn(`${where}: англи утга дутуу`);
    }
    checkStringArray(entry.on, `${where}.on`, { required: false });
    checkStringArray(entry.kun, `${where}.kun`, { required: false });
    if (entry.rad != null && !/^[\u2E80-\u2FFF\u3400-\u9FFF\uF900-\uFAFF]$/u.test(entry.rad)) {
      err(`${where}: rad нэг ханз/радикал тэмдэгт биш (${entry.rad})`);
    }
    checkMnArray(entry.mn, where, entry.mq);
    if (!Array.isArray(entry.w)) {
      err(`${where}: w массив биш`);
    } else {
      entry.w.forEach((word, wordIndex) => {
        const ww = `${where}.w[${wordIndex}]`;
        if (!isPlainObject(word)) err(`${ww}: object биш`);
        else {
          if (!isNonEmptyString(word.w)) err(`${ww}.w байхгүй`);
          if (!isNonEmptyString(word.r)) err(`${ww}.r байхгүй`);
          if (!isLevel(word.lvl)) err(`${ww}.lvl буруу (${word.lvl})`);
          if (word.mn != null && !isNonEmptyString(word.mn)) err(`${ww}.mn хоосон`);
        }
      });
    }
    allKanji.push(entry);
  });
}
if (meta && meta.counts?.kanji !== allKanji.length) err(`kanji нийт ${allKanji.length} ≠ meta ${meta.counts?.kanji}`);

const draftKanji = allKanji.filter((e) => e.mq === "draft");
if (meta && meta.counts?.kanjiDraft !== draftKanji.length) {
  err(`kanjiDraft: meta ${meta.counts?.kanjiDraft} ≠ mq=draft ${draftKanji.length}`);
}
for (const entry of draftKanji) {
  if (kanjiDraft[entry.k] === undefined) warn(`kanji-draft.json-д байхгүй: ${entry.k}`);
}

// --- Strokes -------------------------------------------------------------------
const strokeKeys = new Set();
for (const lv of LEVELS) {
  const strokes = readJson(path.join(DATA, `strokes/${lv.toLowerCase()}.json`));
  if (!isPlainObject(strokes)) {
    err(`strokes/${lv.toLowerCase()}.json object биш`);
    continue;
  }
  for (const [key, paths] of Object.entries(strokes)) {
    strokeKeys.add(key);
    if (!kanjiSet.has(key)) err(`strokes/${lv.toLowerCase()}: kanji биш key "${key}"`);
    if (!Array.isArray(paths) || !paths.every(isNonEmptyString)) {
      err(`strokes/${lv.toLowerCase()}.${key}: string[] байх ёстой`);
    }
  }
}
if (meta && meta.counts?.strokes !== strokeKeys.size) {
  err(`strokes нийт ${strokeKeys.size} ≠ meta ${meta.counts?.strokes}`);
}
const missingStroke = [...kanjiSet].filter((k) => !strokeKeys.has(k));
if (missingStroke.length) warn(`stroke өгөгдөлгүй kanji: ${missingStroke.length} (жишээ: ${missingStroke.slice(0, 5).join(" ")})`);

// --- Vocab ↔ kanji reference ---------------------------------------------------
const missingVocabKanji = [];
for (const vocab of allVocab) {
  for (const ch of vocab.kd ?? []) {
    if (!kanjiSet.has(ch)) missingVocabKanji.push(`${vocab.w} → ${ch}`);
  }
}
if (missingVocabKanji.length) {
  err(`Үгийн сангийн ханзны холбоос тасарсан: ${missingVocabKanji.length} (жишээ: ${missingVocabKanji.slice(0, 8).join(", ")})`);
}

const vocabRefs = new Set(allVocab.map((item) => `${item.w}|${item.r}|${item.lvl}`));
const badKanjiWords = [];
for (const kanji of allKanji) {
  for (const word of kanji.w ?? []) {
    if (!vocabRefs.has(`${word.w}|${word.r}|${word.lvl}`)) {
      badKanjiWords.push(`${kanji.k} → ${word.w}|${word.r}|${word.lvl}`);
    }
  }
}
if (badKanjiWords.length) {
  err(`Kanji → vocab reference тасарсан: ${badKanjiWords.length} (жишээ: ${badKanjiWords.slice(0, 8).join(", ")})`);
}

// --- Grammar -------------------------------------------------------------------
let grammarCount = 0;
const grammarIds = new Set();
const allGrammar = [];
for (const lv of LEVELS) {
  const arr = readJson(path.join(DATA, `grammar/${lv.toLowerCase()}.json`));
  if (!Array.isArray(arr)) {
    err(`grammar/${lv.toLowerCase()}.json массив биш`);
    continue;
  }
  grammarCount += arr.length;
  if (meta && meta.counts?.byLevel?.grammar?.[lv] !== arr.length) {
    err(`grammar ${lv}: файл ${arr.length} ≠ meta ${meta.counts?.byLevel?.grammar?.[lv]}`);
  }
  for (const entry of arr) {
    const where = `grammar/${lv.toLowerCase()} ${entry?.id ?? "?"}`;
    if (!isPlainObject(entry)) {
      err(`${where}: object биш`);
      continue;
    }
    if (!isNonEmptyString(entry.id)) err(`${where}: id байхгүй`);
    else if (grammarIds.has(entry.id)) err(`${where}: grammar id давхардсан`);
    else grammarIds.add(entry.id);
    if (entry.lvl !== lv) err(`${where}: lvl=${entry.lvl}, файл=${lv}`);
    if (!isNonEmptyString(entry.p)) err(`${where}: p байхгүй`);
    if (typeof entry.en !== "string" && !isStringArray(entry.en)) err(`${where}: en хоосон`);
    if (!isNonEmptyString(entry.mn)) err(`${where}: mn байхгүй`);
    if (!isNonEmptyString(entry.src)) err(`${where}: src байхгүй`);
    if (!Array.isArray(entry.related) || !entry.related.every(isNonEmptyString)) {
      err(`${where}: related string[] байх ёстой`);
    }
    if (!Array.isArray(entry.ex)) err(`${where}: ex массив биш`);
    else entry.ex.forEach((ex, exIndex) => checkExample(ex, `${where}.ex[${exIndex}]`));
    allGrammar.push(entry);
  }
}
if (meta && meta.counts?.grammar !== grammarCount) err(`grammar нийт ${grammarCount} ≠ meta ${meta.counts?.grammar}`);

const brokenGrammarLinks = [];
for (const grammar of allGrammar) {
  for (const target of grammar.related ?? []) {
    if (!grammarIds.has(target)) brokenGrammarLinks.push(`${grammar.id} → ${target}`);
  }
}
if (brokenGrammarLinks.length) {
  err(`Дүрмийн холбоосын ID олдсонгүй: ${brokenGrammarLinks.length} (жишээ: ${brokenGrammarLinks.slice(0, 8).join(", ")})`);
}

// --- Search index --------------------------------------------------------------
if (search) {
  if (!Array.isArray(search.v) || !Array.isArray(search.k) || !Array.isArray(search.g)) {
    err("search.json: v/k/g массив байх ёстой");
  } else {
    if (search.v.length !== allVocab.length) err(`search.v ${search.v.length} ≠ vocab ${allVocab.length}`);
    if (search.k.length !== allKanji.length) err(`search.k ${search.k.length} ≠ kanji ${allKanji.length}`);
    if (search.g.length !== grammarCount) err(`search.g ${search.g.length} ≠ grammar ${grammarCount}`);

    let badVocabIndex = 0;
    let badKanjiIndex = 0;
    let badGrammarIndex = 0;
    for (const row of search.v) {
      if (!Array.isArray(row) || row.length !== 6 || !vocabIds.has(row[5])) badVocabIndex += 1;
    }
    for (const row of search.k) {
      if (!Array.isArray(row) || row.length !== 5 || !kanjiSet.has(row[0])) badKanjiIndex += 1;
    }
    for (const row of search.g) {
      if (!Array.isArray(row) || row.length !== 4 || !grammarIds.has(row[3])) badGrammarIndex += 1;
    }
    if (badVocabIndex) err(`search.v: бодит үгтэй холбогдоогүй ID ${badVocabIndex}`);
    if (badKanjiIndex) err(`search.k: бодит ханзгүй мөр ${badKanjiIndex}`);
    if (badGrammarIndex) err(`search.g: бодит дүрэмтэй холбогдоогүй ID ${badGrammarIndex}`);
  }
}

// --- Machine translation stable keys ------------------------------------------
for (const [key, value] of Object.entries(machineVocab)) {
  if (/^\d{1,4}$/.test(key)) {
    err(`machine/vocab.json: index-based key сэжигтэй "${key}" — stable vocab ID байх ёстой`);
  } else if (!vocabIds.has(key)) {
    err(`machine/vocab.json: corpus-д байхгүй vocab ID "${key}"`);
  }
  if (!isNonEmptyString(value)) err(`machine/vocab.json: "${key}" хоосон орчуулга`);
}
for (const [key, value] of Object.entries(machineKanji)) {
  if ([...key].length !== 1) err(`machine/kanji.json: key нэг ханз биш "${key}"`);
  else if (!kanjiSet.has(key)) err(`machine/kanji.json: corpus-д байхгүй kanji "${key}"`);
  if (!isNonEmptyString(value)) err(`machine/kanji.json: "${key}" хоосон орчуулга`);
}
for (const [key, value] of Object.entries(machineGrammar)) {
  if (!grammarIds.has(key)) err(`machine/grammar.json: corpus-д байхгүй grammar ID "${key}"`);
  if (!isNonEmptyString(value)) err(`machine/grammar.json: "${key}" хоосон орчуулга`);
}
for (const [label, store] of [["machine/vex.json", machineVex], ["machine/gex.json", machineGex]]) {
  for (const [key, value] of Object.entries(store)) {
    if (!isNonEmptyString(key) || !isNonEmptyString(value)) err(`${label}: хоосон key эсвэл орчуулга`);
  }
}

// --- Meta counts and content ---------------------------------------------------
const curatedVocab = allVocab.filter((v) => v.mq === "curated");
if (meta && meta.counts?.vocabMnCurated !== curatedVocab.length) {
  err(`vocabMnCurated: meta ${meta.counts?.vocabMnCurated} ≠ curated ${curatedVocab.length}`);
}
for (const lv of LEVELS) {
  const actual = curatedVocab.filter((v) => v.lvl === lv).length;
  if (meta?.counts?.byLevel?.vocabMn?.[lv] !== actual) {
    err(`vocabMn ${lv}: meta ${meta?.counts?.byLevel?.vocabMn?.[lv]} ≠ curated ${actual}`);
  }
}

const vocabExamples = allVocab.flatMap((v) => v.ex ?? []);
const grammarExamples = allGrammar.flatMap((g) => g.ex ?? []);
const translatedVocabExamples = vocabExamples.filter((e) => isNonEmptyString(e.mn)).length;
const translatedGrammarExamples = grammarExamples.filter((e) => isNonEmptyString(e.mn)).length;
if (translatedVocabExamples !== vocabExamples.length) {
  err(`Үгийн сангийн жишээнүүдийн MN орчуулга дутуу: ${vocabExamples.length - translatedVocabExamples}/${vocabExamples.length}`);
}
if (translatedGrammarExamples !== grammarExamples.length) {
  err(`Дүрмийн жишээнүүдийн MN орчуулга дутуу: ${grammarExamples.length - translatedGrammarExamples}/${grammarExamples.length}`);
}
for (const [field, actual] of [
  ["vocabExampleTotal", vocabExamples.length],
  ["vocabExampleMn", translatedVocabExamples],
  ["grammarExampleTotal", grammarExamples.length],
  ["grammarExampleMn", translatedGrammarExamples],
]) {
  if (meta && meta.counts?.[field] !== actual) {
    err(`${field}: meta ${meta.counts?.[field]} ≠ бодит ${actual}`);
  }
}

const vocabFgMissing = vocabExamples.filter((e) => KANJI.test(e.ja) && !isNonEmptyString(e.fg)).length;
const vocabFgNeeded = vocabExamples.filter((e) => KANJI.test(e.ja)).length;
const grammarFgMissing = grammarExamples.filter((e) => KANJI.test(e.ja) && !isNonEmptyString(e.fg)).length;
const grammarFgNeeded = grammarExamples.filter((e) => KANJI.test(e.ja)).length;
if (vocabFgNeeded && vocabFgMissing / vocabFgNeeded > 0.2) {
  warn(`Үгийн жишээний furigana дутуу: ${vocabFgMissing}/${vocabFgNeeded} (${((100 * vocabFgMissing) / vocabFgNeeded).toFixed(1)}%)`);
}
if (grammarFgMissing) warn(`Дүрмийн жишээний furigana дутуу: ${grammarFgMissing}/${grammarFgNeeded}`);

const latinMn = allVocab
  .flatMap((v) => (v.mn ?? []).map((gloss) => ({ id: v.id, gloss })))
  .filter(({ gloss }) => LATIN.test(gloss));
if (latinMn.length) {
  warn(`MN утгад латин/англи холилдсон: ${latinMn.length} (жишээ: ${latinMn.slice(0, 3).map((x) => `${x.id}=${x.gloss}`).join("; ")})`);
}

if (meta) {
  if (!isNonEmptyString(meta.version)) err("meta.version байхгүй");
  if (!isNonEmptyString(meta.builtAt) || !Number.isFinite(Date.parse(meta.builtAt))) {
    err("meta.builtAt хүчинтэй ISO огноо биш");
  }
  if (!Array.isArray(meta.levels) || LEVELS.some((lv) => !meta.levels.includes(lv))) {
    err("meta.levels N5–N1-ийг агуулаагүй");
  }
  if (!isPlainObject(meta.counts)) err("meta.counts байхгүй");
  if (!isPlainObject(meta.content)) err("meta.content байхгүй");
  if (!Array.isArray(meta.sources) || meta.sources.length === 0) {
    err("meta.sources байхгүй — source attribution/version metadata шаардлагатай");
  } else {
    const sourceIds = new Set();
    meta.sources.forEach((source, index) => {
      const where = `meta.sources[${index}]`;
      if (!isPlainObject(source)) {
        err(`${where}: object биш`);
        return;
      }
      if (!isNonEmptyString(source.id)) err(`${where}.id байхгүй`);
      else if (sourceIds.has(source.id)) err(`${where}.id давхардсан`);
      else sourceIds.add(source.id);
      for (const field of ["name", "url", "license", "retrievedAt", "sha256"]) {
        if (!isNonEmptyString(source[field])) err(`${where}.${field} байхгүй`);
      }
      if (isNonEmptyString(source.url)) {
        try {
          new URL(source.url);
        } catch {
          err(`${where}.url хүчинтэй URL биш`);
        }
      }
      if (isNonEmptyString(source.sha256) && !/^[a-f0-9]{64}$/i.test(source.sha256)) {
        err(`${where}.sha256 64 hex тэмдэгт биш`);
      }
      if (isNonEmptyString(source.retrievedAt) && !Number.isFinite(Date.parse(source.retrievedAt))) {
        err(`${where}.retrievedAt хүчинтэй ISO огноо биш`);
      }
    });
    for (const id of REQUIRED_SOURCE_IDS) {
      if (!sourceIds.has(id)) err(`meta.sources: source "${id}" дутуу`);
    }
    const latestSource = Math.max(
      ...meta.sources.map((source) => Date.parse(source.retrievedAt)).filter(Number.isFinite),
    );
    if (Number.isFinite(Date.parse(meta.builtAt)) && Number.isFinite(latestSource) && Date.parse(meta.builtAt) < latestSource) {
      err(`meta.builtAt (${meta.builtAt}) эх сурвалжийн сүүлийн retrievedAt-аас хуучин`);
    }
  }

  const readingContent = readJson(path.join(CONTENT, "reading.json"));
  const listeningContent = readJson(path.join(CONTENT, "listening.json"));
  const termsContent = readJson(path.join(CONTENT, "mn/terms.json"));
  const contentCounts = {
    readingPassages: Array.isArray(readingContent) ? readingContent.length : undefined,
    listeningLessons: Array.isArray(listeningContent) ? listeningContent.length : undefined,
    grammarExplained: allGrammar.filter((g) => isNonEmptyString(g.mn)).length,
    kanjiMnemonics: allKanji.filter((k) => isNonEmptyString(k.mn_mem)).length,
    glossaryTerms: isPlainObject(termsContent) ? Object.keys(termsContent).length : undefined,
  };
  for (const [field, actual] of Object.entries(contentCounts)) {
    if (actual === undefined) continue;
    if (meta.content?.[field] !== actual) {
      err(`meta.content.${field}: meta ${meta.content?.[field]} ≠ бодит ${actual}`);
    }
  }
}

// --- UI i18n: EN block must contain zero Cyrillic ---------------------------------
try {
  const src = fs.readFileSync(I18N, "utf-8");
  if (!src.includes("export const ui = {")) err("i18n.ts: export const ui олдсонгүй");
  const enBlock = src.match(/\n  en: \{[\s\S]*?\n  \},/);
  if (enBlock) {
    enBlock[0].split("\n").forEach((line, index) => {
      if (CYRILLIC.test(line)) err(`i18n EN блок кирилл агуулсан (мөр ${index + 1}): ${line.trim().slice(0, 80)}`);
    });
  } else {
    err("i18n EN блок олдсонгүй");
  }
} catch (e) {
  err(`i18n.ts уншиж чадсангүй: ${e}`);
}

// --- Report --------------------------------------------------------------------
console.log(`vocab ${allVocab.length} (curated ${curatedVocab.length}, draft ${draftVocab.length}), kanji ${allKanji.length} (draft ${draftKanji.length}), grammar ${grammarCount}`);
console.log(`review records ${Object.keys(reviewStore.records).length} — ${JSON.stringify(reviewResult.statuses)}`);
console.log(`Монгол жишээ орчуулга: үгийн сан ${translatedVocabExamples}/${vocabExamples.length}, дүрэм ${translatedGrammarExamples}/${grammarExamples.length}`);
for (const warning of warnings.slice(0, 30)) console.log("  WARN ", warning);
if (warnings.length > 30) console.log(`  ... өөр ${warnings.length - 30} анхааруулга`);
for (const error of errors.slice(0, 50)) console.log("  ERROR", error);
if (errors.length > 50) console.log(`  ... өөр ${errors.length - 50} алдаа`);
console.log(errors.length ? `FAIL: ${errors.length} алдаа, ${warnings.length} анхааруулга` : `OK: алдаа байхгүй, ${warnings.length} анхааруулга`);
process.exit(errors.length ? 1 : 0);
