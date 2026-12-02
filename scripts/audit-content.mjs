#!/usr/bin/env node
/**
 * Мастер контентын аудит — зөвхөн уншина, юу ч бичихгүй.
 * ------------------------------------------------------------------
 * `data:validate` нь схем/бүтцийн хаалт; энэ скрипт нь чанарын бодит
 * төлөвийг (mq, фуригана, радикал, холбоос, давхардал, мета нийцэл)
 * тоогоор гаргаж, аудитын тайлангийн баримт болно.
 *
 * Ажиллуулах:
 *   npm run data:audit             # хүн уншихад тохиромжтой дүгнэлт
 *   npm run data:audit -- --json=.cache/audit.json
 *
 * Гарах код: бүтцийн алдаа (rad, ruby, meta зөрүү) байвал 1.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const KANJI_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u{20000}-\u{2FFFF}]/u;
const RAD_RE = /^[\u2E80-\u2FFF\u3400-\u9FFF\uF900-\uFAFF]$/u;
const LATIN_RE = /[A-Za-z]/;
const CYR_RE = /[\u0400-\u04FF]/;

const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const unruby = (fg) => fg.replace(/\{([^|{}]+)\|([^|{}]+)\}/g, "$1");
const pct = (a, b) => (b === 0 ? "0.0" : ((a / b) * 100).toFixed(1));

const vocab = Object.fromEntries(LEVELS.map((l) => [l, readJson(`public/data/vocab/${l.toLowerCase()}.json`)]));
const kanji = Object.fromEntries(LEVELS.map((l) => [l, readJson(`public/data/kanji/${l.toLowerCase()}.json`)]));
const grammar = Object.fromEntries(LEVELS.map((l) => [l, readJson(`public/data/grammar/${l.toLowerCase()}.json`)]));
const meta = readJson("public/data/index/meta.json");
const reviews = readJson("content/mn/reviews.json");
const reading = readJson("content/reading.json");
const listening = readJson("content/listening.json");
const curriculum = readJson("content/curriculum.json");
const terms = readJson("content/mn/terms.json");

// ---------- Үгийн сан ----------
const vRows = [];
const vocabWordKeys = new Set();
const glossGroups = new Map();
const vocabIds = new Set();
let dupVocabIds = 0;
for (const lvl of LEVELS) {
  for (const v of vocab[lvl]) {
    if (vocabIds.has(v.id)) dupVocabIds += 1;
    vocabIds.add(v.id);
    vocabWordKeys.add(`${v.w}|${v.r}`);
    const ex = v.ex || [];
    const exKanji = ex.filter((e) => KANJI_RE.test(e.ja || ""));
    vRows.push({
      lvl,
      mq: v.mq,
      mn: v.mn || [],
      ex: ex.length,
      exKanji: exKanji.length,
      exNoFg: exKanji.filter((e) => !e.fg).length,
      exBadFg: ex.filter((e) => e.fg && unruby(e.fg) !== e.ja).length,
      exNoMn: ex.filter((e) => !e.mn).length,
    });
    for (const g of v.mn || []) {
      const key = g.trim().toLowerCase();
      if (!key) continue;
      if (!glossGroups.has(key)) glossGroups.set(key, new Set());
      glossGroups.get(key).add(v.w);
    }
  }
}
const vBy = (fn) => vRows.reduce((a, r) => a + fn(r), 0);
const vLevel = (lvl) => vRows.filter((r) => r.lvl === lvl);

// ---------- Ханз ----------
const kRows = [];
const seen = new Set();
let dupChars = 0;
const wKeys = new Set();
for (const lvl of LEVELS) {
  for (const k of kanji[lvl]) {
    if (seen.has(k.k)) dupChars += 1;
    seen.add(k.k);
    const w = k.w || [];
    for (const x of w) wKeys.add(`${x.w}|${x.r}`);
    kRows.push({
      lvl,
      k: k.k,
      mq: k.mq,
      rad: k.rad,
      on: k.on || [],
      kun: k.kun || [],
      en: k.en || [],
      mn: k.mn || [],
      mem: k.mn_mem,
      w: w.length,
      wNoMn: w.filter((x) => !x.mn).length,
      wLatin: w.filter((x) => LATIN_RE.test(x.mn || "")).length,
    });
  }
}
const kBy = (fn) => kRows.reduce((a, r) => a + fn(r), 0);
const kLevel = (lvl) => kRows.filter((r) => r.lvl === lvl);

// ---------- Дүрэм ----------
const gRows = [];
for (const lvl of LEVELS) {
  for (const g of grammar[lvl]) {
    const ex = g.ex || [];
    const exKanji = ex.filter((e) => KANJI_RE.test(e.ja || ""));
    gRows.push({
      lvl,
      mn: g.mn,
      ex: ex.length,
      exNoFg: exKanji.filter((e) => !e.fg).length,
      exBadFg: ex.filter((e) => e.fg && unruby(e.fg) !== e.ja).length,
      exNoMn: ex.filter((e) => !e.mn).length,
      related: (g.related || []).length,
    });
  }
}

// ---------- Мета ----------
const sourceDates = (meta.sources || []).map((s) => Date.parse(s.retrievedAt)).filter(Number.isFinite);
const latestSource = sourceDates.length ? Math.max(...sourceDates) : NaN;
const actual = {
  vocab: vRows.length,
  kanji: kRows.length,
  grammar: gRows.length,
  vocabExampleMn: vBy((r) => r.ex) - vBy((r) => r.exNoMn),
  vocabExampleTotal: vBy((r) => r.ex),
  grammarExampleMn: gRows.reduce((a, r) => a + r.ex - r.exNoMn, 0),
  grammarExampleTotal: gRows.reduce((a, r) => a + r.ex, 0),
  readingPassages: Array.isArray(reading) ? reading.length : 0,
  listeningLessons: Array.isArray(listening) ? listening.length : 0,
  grammarExplained: gRows.filter((r) => r.mn && String(r.mn).trim()).length,
  kanjiMnemonics: kBy((r) => (r.mem ? 1 : 0)),
  glossaryTerms: Object.keys(terms).length,
};
const metaMatches = {
  vocab: meta.counts?.vocab === actual.vocab,
  kanji: meta.counts?.kanji === actual.kanji,
  grammar: meta.counts?.grammar === actual.grammar,
  vocabExampleMn: meta.counts?.vocabExampleMn === actual.vocabExampleMn && meta.counts?.vocabExampleTotal === actual.vocabExampleTotal,
  grammarExampleMn: meta.counts?.grammarExampleMn === actual.grammarExampleMn && meta.counts?.grammarExampleTotal === actual.grammarExampleTotal,
  readingPassages: meta.content?.readingPassages === actual.readingPassages,
  listeningLessons: meta.content?.listeningLessons === actual.listeningLessons,
  grammarExplained: meta.content?.grammarExplained === actual.grammarExplained,
  kanjiMnemonics: meta.content?.kanjiMnemonics === actual.kanjiMnemonics,
  glossaryTerms: meta.content?.glossaryTerms === actual.glossaryTerms,
};

const problems = {
  invalidRad: kRows.filter((r) => !RAD_RE.test(r.rad ?? "")).map((r) => `${r.lvl}/${r.k}:${r.rad}`),
  missingRad: kRows.filter((r) => !r.rad).map((r) => `${r.lvl}/${r.k}`),
  badRuby: vBy((r) => r.exBadFg) + gRows.reduce((a, r) => a + r.exBadFg, 0),
  missingReadings: kRows.filter((r) => r.on.length === 0 && r.kun.length === 0).map((r) => `${r.lvl}/${r.k}`),
  emptyMn: vRows.filter((r) => !r.mn.some((g) => String(g).trim())).length,
  metaMismatch: Object.entries(metaMatches).filter(([, ok]) => !ok).map(([k]) => k),
  staleBuiltAt: Number.isFinite(latestSource) && Date.parse(meta.builtAt) < latestSource,
};

const report = {
  generatedAt: new Date().toISOString(),
  vocab: {
    total: vRows.length,
    perLevel: Object.fromEntries(LEVELS.map((l) => [l, vLevel(l).length])),
    mq: {
      curated: vBy((r) => (r.mq === "curated" ? 1 : 0)),
      draft: vBy((r) => (r.mq === "draft" ? 1 : 0)),
      auto: vBy((r) => (r.mq === "auto" ? 1 : 0)),
    },
    perLevelDetail: Object.fromEntries(
      LEVELS.map((l) => {
        const rows = vLevel(l);
        const exKanji = rows.reduce((a, r) => a + r.exKanji, 0);
        const exNoFg = rows.reduce((a, r) => a + r.exNoFg, 0);
        return [l, {
          noExamples: rows.filter((r) => r.ex === 0).length,
          examples: rows.reduce((a, r) => a + r.ex, 0),
          furiganaMissing: exNoFg,
          furiganaNeeded: exKanji,
          furiganaPct: pct(exNoFg, exKanji),
        }];
      }),
    ),
    examples: {
      total: vBy((r) => r.ex),
      withKanji: vBy((r) => r.exKanji),
      furiganaMissing: vBy((r) => r.exNoFg),
      furiganaPct: pct(vBy((r) => r.exNoFg), vBy((r) => r.exKanji)),
      noMn: vBy((r) => r.exNoMn),
      badRuby: vBy((r) => r.exBadFg),
    },
    wordsWithoutExamples: vRows.filter((r) => r.ex === 0).length,
    latinMn: vRows.filter((r) => r.mn.some((g) => LATIN_RE.test(g))).length,
    noCyrillicMn: vRows.filter((r) => !r.mn.some((g) => CYR_RE.test(g))).length,
    sharedGlossGroups: [...glossGroups.values()].filter((s) => s.size > 1).length,
    duplicateIds: dupVocabIds,
  },
  kanji: {
    total: kRows.length,
    perLevel: Object.fromEntries(LEVELS.map((l) => [l, kLevel(l).length])),
    mq: {
      curated: kBy((r) => (r.mq === "curated" ? 1 : 0)),
      draft: kBy((r) => (r.mq === "draft" ? 1 : 0)),
      auto: kBy((r) => (r.mq === "auto" ? 1 : 0)),
    },
    radicals: {
      missing: problems.missingRad.length,
      invalid: problems.invalidRad.length,
      distinct: new Set(kRows.map((r) => r.rad)).size,
    },
    mnemonics: actual.kanjiMnemonics,
    mnemonicsPerLevel: Object.fromEntries(LEVELS.map((l) => [l, kLevel(l).filter((r) => r.mem).length])),
    compounds: {
      rows: kBy((r) => r.w),
      withoutMn: kBy((r) => r.wNoMn),
      withLatin: kBy((r) => r.wLatin),
      kanjiWithoutCompounds: kRows.filter((r) => r.w === 0).length,
      distinctWords: wKeys.size,
      withoutVocab: [...wKeys].filter((key) => !vocabWordKeys.has(key)).length,
    },
    duplicateChars: dupChars,
  },
  grammar: {
    total: gRows.length,
    examples: gRows.reduce((a, r) => a + r.ex, 0),
    furiganaMissing: gRows.reduce((a, r) => a + r.exNoFg, 0),
    badRuby: gRows.reduce((a, r) => a + r.exBadFg, 0),
    withoutMn: gRows.filter((r) => !r.mn || !String(r.mn).trim()).length,
    withoutRelations: gRows.filter((r) => r.related === 0).length,
  },
  content: {
    readingPassages: actual.readingPassages,
    readingPerLevel: Object.fromEntries(LEVELS.map((l) => [l, reading.filter((p) => (p.lvl ?? p.level) === l).length])),
    listeningLessons: actual.listeningLessons,
    curriculumPlans: Object.keys(curriculum).length,
    glossaryTerms: actual.glossaryTerms,
  },
  review: {
    records: Object.values(reviews.records || {}).length,
    kanjiWordRows: kBy((r) => r.w),
    byStatus: Object.values(reviews.records || {}).reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {}),
  },
  meta: {
    builtAt: meta.builtAt,
    latestSourceAt: Number.isFinite(latestSource) ? new Date(latestSource).toISOString() : null,
    sources: (meta.sources || []).map((s) => `${s.id}@${String(s.sha256).slice(0, 12)}`),
    matches: metaMatches,
  },
  problems,
  structuralOk: problems.invalidRad.length === 0 && problems.missingRad.length === 0 && problems.badRuby === 0 && problems.metaMismatch.length === 0 && !problems.staleBuiltAt,
};

// ---------- Гаралт ----------
const jsonArg = process.argv.find((a) => a.startsWith("--json="));
if (jsonArg) {
  const file = path.resolve(ROOT, jsonArg.slice("--json=".length));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`✓ JSON: ${path.relative(ROOT, file)}`);
}

const line = (label, value) => console.log(`  ${label.padEnd(34, ".")} ${value}`);
console.log("\nNihongo Dōjō — мастер контентын аудит");
console.log("\nҮгийн сан");
line("нийт үг", report.vocab.total);
line("curated / draft / auto", `${report.vocab.mq.curated} / ${report.vocab.mq.draft} / ${report.vocab.mq.auto}`);
line("жишээ өгүүлбэр", report.vocab.examples.total);
line("жишээ MN дутуу", report.vocab.examples.noMn);
line("фуригана дутуу", `${report.vocab.examples.furiganaMissing} (${report.vocab.examples.furiganaPct}%)`);
line("буруу ruby (round-trip)", report.vocab.examples.badRuby);
line("жишээгүй үг", `${report.vocab.wordsWithoutExamples} (${pct(report.vocab.wordsWithoutExamples, report.vocab.total)}%)`);
line("латин хольцтой MN", report.vocab.latinMn);
line("давхардсан утгын бүлэг", report.vocab.sharedGlossGroups);

console.log("\nХанз");
line("нийт ханз", report.kanji.total);
line("radical дутуу / буруу", `${report.kanji.radicals.missing} / ${report.kanji.radicals.invalid}`);
line("ялгаатай радикал", report.kanji.radicals.distinct);
line("сануулга (mnemonic)", `${report.kanji.mnemonics} (${pct(report.kanji.mnemonics, report.kanji.total)}%)`);
line("холбоос үг", `${report.kanji.compounds.rows} (MN дутуу ${report.kanji.compounds.withoutMn}, тасарсан ${report.kanji.compounds.withoutVocab})`);
line("үггүй ханз", `${report.kanji.compounds.kanjiWithoutCompounds} (${pct(report.kanji.compounds.kanjiWithoutCompounds, report.kanji.total)}%)`);

console.log("\nДүрэм");
line("нийт дүрэм", report.grammar.total);
line("жишээ / фуригана дутуу", `${report.grammar.examples} / ${report.grammar.furiganaMissing}`);
line("харилцан холбоосгүй", `${report.grammar.withoutRelations} (${pct(report.grammar.withoutRelations, report.grammar.total)}%)`);

console.log("\nКонтент ба гарц");
line("уншлага / сонсгол", `${report.content.readingPassages} / ${report.content.listeningLessons}`);
line("төлөвлөгөө / глоссар", `${report.content.curriculumPlans} / ${report.content.glossaryTerms}`);
line("хянасан review", `${report.review.records} / ${report.review.kanjiWordRows} w мөр`);
line("meta.builtAt", report.meta.builtAt);
line("эх сурвалж", report.meta.sources.join(", "));

const mismatch = problems.metaMismatch;
if (mismatch.length || problems.staleBuiltAt || problems.invalidRad.length || problems.badRuby) {
  console.log("\nБүтцийн алдаа:");
  if (problems.invalidRad.length) console.log(`  ✗ хүчингүй radical: ${problems.invalidRad.length} (${problems.invalidRad.slice(0, 5).join(", ")})`);
  if (problems.badRuby) console.log(`  ✗ буруу ruby: ${problems.badRuby}`);
  if (mismatch.length) console.log(`  ✗ meta зөрүү: ${mismatch.join(", ")}`);
  if (problems.staleBuiltAt) console.log(`  ✗ meta.builtAt эх сурвалжаас хуучин`);
  process.exitCode = 1;
} else {
  console.log("\n✓ Бүтцийн шалгалт цэвэр (radical, ruby, meta).");
}
