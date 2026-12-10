#!/usr/bin/env node
/**
 * N2 БАГЦ ИМПОРТ — эх HTML прототипүүдээс цэвэр, normalize хийсэн өгөгдөл.
 * ---------------------------------------------------------------------------
 * `imports/n2-exam-drafts/*.html` доторх `const QUESTIONS` / `const DAYS`
 * массивуудыг уншиж, дараах алхмуудыг гүйцэтгэнэ:
 *
 *   1. HTML tag (`<u>`, `<br>`, `<b>`, `<table>` …) цэвэрлэж, entity задлана.
 *   2. Асуултыг normalized stem hash-аар дедупликац хийнэ — нэг эх асуулт
 *      зөвхөн нэг удаа бичигдэж, багцууд id-аар л заана.
 *   3. Нэг асуулт дотор давхардсан сонголтыг илрүүлж, асуултыг хасна.
 *   4. Тайлбар дахь хуучин «N番» дугаарыг зөв хариултын дугаарт засна.
 *   5. Хоосон/хог тэмдэглэлийг тайлбараас цэвэрлэнэ.
 *   6. N2 үгийн сан, ханзны сангаас түлхүүр үг/ханзны тайлбар нэгтгэнэ.
 *   7. `src/data/exams/n2/questions.json` (bank) ба `manifest.json`
 *      (багц + 7 хоногийн хөтөлбөрийн id жагсаалт) бичнэ.
 *
 * Ажиллуулах: node scripts/import-n2-packs.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SRC = "imports/n2-exam-drafts";
const OUT = "src/data/exams/n2";

interface RawQ {
  id: number | string;
  uid?: string;
  section: string;
  mondai: string;
  prompt: string;
  passage?: string;
  question: string;
  target_word?: string;
  options: string[];
  correct: number;
  star_index?: number;
  prediction_rationale?: string;
  rationale?: string;
  explanation: string;
  day?: number;
}
interface RawDay {
  day: number;
  shortTitle: string;
  fullTitle: string;
  goal: string;
  passTargetPct: number;
  timeMin: number;
  listeningTask: string;
  questions: RawQ[];
}
interface VocabRow { id: string; w: string; r: string; mn: string[]; en?: string[] }
interface KanjiRow { k: string; on?: string; kun?: string; mn?: string[] }

/* ── HTML / текст цэвэрлэгээ ── */

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&middot;": "·",
};
function decode(t: string): string {
  return t.replace(/&[a-z#0-9]+;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m);
}
/** Прототипийн HTML-ийг аюулгүй энгийн текст болгоно. */
export function sanitize(t: unknown): string {
  if (typeof t !== "string") return "";
  let s = t
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li|tr)\s*>/gi, "\n")
    .replace(/<\s*(td|th)[^>]*>/gi, " / ")
    .replace(/<[^>]+>/g, "");
  s = decode(s);
  return s.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
/** Япон текст доторх илүүдэл зайг хэвийн болгоно (мөр тус бүрээр). */
function tidyJa(t: string): string {
  return t.split("\n").map((l) => l.replace(/[ \u3000]{2,}/g, " ").trim()).filter(Boolean).join("\n");
}
const plain = (t: unknown) => sanitize(t).replace(/\s+/g, "");

/* ── HTML-ээс массив гаргах ── */

function grabArray(html: string, name: string): unknown[] | null {
  const at = html.indexOf(`const ${name} = `);
  if (at < 0) return null;
  const start = html.indexOf("[", at);
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "[") depth++;
    else if (c === "]") { depth--; if (depth === 0) return JSON.parse(html.slice(start, i + 1)); }
  }
  return null;
}

const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");
const FILES = {
  final: "jlpt_n2_2026_12_final_exam.html",
  dokkai: "jlpt_n2_2026_12_dokkai_23_exam.html",
  lang: "jlpt_n2_2026_12_lang2_52_exam.html",
  days: "jlpt_n2_7day_pass_system.html",
};

/* ── Mondai жин ба хэсэг ── */

/** Прототипийн оноо тооцогчоос авсан реалист жин (UnoJapano item биш, зөвхөн томьёо). */
export const MONDAI_WEIGHT: Record<number, number> = {
  1: 1.0, 2: 1.0, 3: 1.0, 4: 1.2, 5: 1.2, 6: 1.5, 7: 1.2, 8: 1.5, 9: 1.4,
  10: 2.0, 11: 2.8, 12: 3.5, 13: 4.0, 14: 3.5, 15: 1.2,
};
export const LISTENING_WEIGHT = [2.2, 2.2, 2.2, 1.2, 3.0] as const;

function mondaiNumber(label: string): number {
  const m = /問題\s*(\d+)/.exec(label ?? "");
  if (m) return Number(m[1]);
  const t = /特訓\s*(\d+)/.exec(label ?? "");
  if (t) return 15;
  return 0;
}
function scoreBucket(mondai: number): "lang" | "reading" {
  return mondai >= 10 && mondai <= 14 ? "reading" : "lang";
}
function sectionLabel(bucket: "lang" | "reading"): "文字・語彙" | "文法" | "読解" {
  return bucket === "reading" ? "読解" : "文字・語彙";
}

/* ── Тайлбар засвар ── */

/** «1番» / «2)» гэх мэт хуучин дугаарыг зөв хариултын дугаарт тааруулна. */
export function fixNumberRefs(text: string, correct: number): { text: string; fixed: number } {
  let fixed = 0;
  const out = text.replace(/([1-4])\s*番/g, (m, d: string) => {
    if (Number(d) === correct) return m;
    fixed += 1;
    return `${correct}番`;
  });
  return { text: out, fixed };
}

/** Зохиогчийн ноорог тэмдэглэлийг хасна. */
export function stripDraftNotes(t: string): string {
  return t
    .replace(/\((?:※\s*)?(?:TODO|FIXME|draft|llm|шулгамж)[^)]*\)/gi, "")
    .replace(/【\s*(?:TODO|FIXME)[^】]*】/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/* ── Stem hash (тогтвортой, давхардалгүй id) ── */

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
export function stemHash(q: Pick<RawQ, "question" | "options">): string {
  return fnv1a(plain(q.question) + "|" + (q.options ?? []).map(plain).sort().join("|"));
}

/* ── Үг/ханз толь ── */

const vocab = JSON.parse(readFileSync("public/data/vocab/n2.json", "utf8")) as VocabRow[];
const kanji = JSON.parse(readFileSync("public/data/kanji/n2.json", "utf8")) as KanjiRow[];
const vocabByWord = new Map(vocab.map((v) => [v.w, v]));
const kanjiByChar = new Map(kanji.map((k) => [k.k, k]));

interface Analysis {
  core: string;
  rationale?: string;
  keyPoint?: string;
  distractors?: string[];
  vocab: { id: string; w: string; r: string; mn: string }[];
  kanji: { c: string; on?: string; kun?: string; mn: string }[];
}

function buildAnalysis(q: RawQ, core: string, rationale: string): Analysis {
  const sentence = `${q.question ?? ""} ${q.passage ?? ""}`;
  const hits: { w: string; r: string; mn: string; id: string; pos: number }[] = [];
  if (q.target_word) {
    const w = sanitize(q.target_word).replace(/\s+/g, "");
    const v = vocabByWord.get(w);
    if (v) hits.push({ w: v.w, r: v.r, mn: v.mn[0] ?? "", id: v.id, pos: 0 });
  }
  /* Гол өгүүлбэрт тохирох N2 үгс — хамгийн урт 3-ыг л авна. */
  for (const v of vocab) {
    if (hits.length >= 3) break;
    if (v.w.length < 2 || hits.some((h) => h.w === v.w)) continue;
    if (sentence.includes(v.w)) hits.push({ w: v.w, r: v.r, mn: v.mn[0] ?? "", id: v.id, pos: sentence.indexOf(v.w) });
  }
  const chips = hits.slice(0, 3).map(({ id, w, r, mn }) => ({ id, w, r, mn }));
  const chars = [...new Set([...(q.target_word ? sanitize(q.target_word) : ""), ...(q.passage ?? "")])]
    .filter((c) => kanjiByChar.has(c))
    .slice(0, 6)
    .map((c) => {
      const k = kanjiByChar.get(c)!;
      return { c, on: k.on, kun: k.kun, mn: k.mn?.[0] ?? "" };
    });

  /* «1) … 2) …» хэлбэрийн харьцуулалтыг салгана. */
  const parts = core.split(/(?=\b[1-4]\))/).filter((p) => /\b[1-4]\)/.test(p));
  const distractors = parts.length >= 2 ? parts.map((p) => p.trim()) : undefined;

  return {
    core: core.replace(/\b[1-4]\)/g, "").replace(/\s{2,}/g, " ").trim(),
    rationale: rationale || undefined,
    keyPoint: rationale ? rationale.split(/(?<=\.)\s/)[0] : undefined,
    distractors,
    vocab: chips,
    kanji: chars,
  };
}

/* ── Асуулт normalize ── */

interface PackQuestion {
  id: string;
  jlptLevel: "N2";
  section: "lang" | "reading";
  sectionLabel: string;
  mondai: number;
  mondaiLabel: string;
  weight: number;
  prompt: string;
  passage?: string;
  question: string;
  targetWord?: string;
  options: string[];
  correct: number;
  starIndex?: number;
  explanation: Analysis;
  source: "original-n2-pack";
  reviewStatus: "pending_mn_review";
}

interface Stats {
  seen: number;
  duplicates: number;
  dupOptions: number;
  numberFixes: number;
  htmlStripped: number;
  dropped: number;
}

const warnings: string[] = [];
const canonical = new Map<string, PackQuestion>();
const alias = new Map<string, string>();
const stats: Record<string, Stats> = {};

function addSource(pack: string, list: RawQ[], day?: number) {
  const st = stats[pack] ??= { seen: 0, duplicates: 0, dupOptions: 0, numberFixes: 0, htmlStripped: 0, dropped: 0 };
  for (const raw of list) {
    st.seen += 1;
    const key = stemHash(raw);
    const hadHtml = /<[a-z][^>]*>/i.test(JSON.stringify(raw));
    const options = (raw.options ?? []).map((o) => tidyJa(sanitize(o)));
    const question = tidyJa(sanitize(raw.question));
    const correct = Number(raw.correct);

    /* Давхардсан сонголт — засах боломжгүй тул хасаж, тайланд бичнэ. */
    if (new Set(options.map(plain)).size !== options.length) {
      st.dupOptions += 1;
      st.dropped += 1;
      warnings.push(`${pack}${day ? ` D${day}` : ""} ${raw.uid ?? raw.id}: давхардсан сонголт — хасав`);
      continue;
    }
    if (options.length !== 4 || options.some((o) => !o) || !Number.isInteger(correct) || correct < 1 || correct > 4) {
      st.dropped += 1;
      warnings.push(`${pack}${day ? ` D${day}` : ""} ${raw.uid ?? raw.id}: схем буруу — хасав`);
      continue;
    }

    const existing = canonical.get(key);
    if (existing) {
      st.duplicates += 1;
      if (raw.uid) alias.set(raw.uid, existing.id);
      continue;
    }

    const mondai = mondaiNumber(raw.mondai);
    if (!mondai || !MONDAI_WEIGHT[mondai]) {
      st.dropped += 1;
      warnings.push(`${pack}${day ? ` D${day}` : ""} ${raw.uid ?? raw.id}: mondai танихгүй «${raw.mondai}»`);
      continue;
    }
    const { text: fixedCore, fixed } = fixNumberRefs(sanitize(raw.explanation), correct);
    st.numberFixes += fixed;
    if (hadHtml) st.htmlStripped += 1;
    const bucket = scoreBucket(mondai);
    const id = `n2q-${fnv1a(key + ":" + (raw.uid ?? raw.id))}`;
    const q: PackQuestion = {
      id,
      jlptLevel: "N2",
      section: bucket,
      sectionLabel: sectionLabel(bucket),
      mondai,
      mondaiLabel: sanitize(raw.mondai).replace(/\s+/g, " "),
      weight: MONDAI_WEIGHT[mondai],
      prompt: sanitize(raw.prompt),
      passage: raw.passage ? tidyJa(sanitize(raw.passage)) : undefined,
      question,
      targetWord: raw.target_word ? sanitize(raw.target_word) : undefined,
      options,
      correct,
      starIndex: typeof raw.star_index === "number" ? raw.star_index : undefined,
      explanation: buildAnalysis(raw, stripDraftNotes(fixedCore), sanitize(raw.prediction_rationale ?? raw.rationale ?? "")),
      source: "original-n2-pack",
      reviewStatus: "pending_mn_review",
    };
    canonical.set(key, q);
    if (raw.uid) alias.set(raw.uid, id);
    /* Грамматик асуултын дэд шошго — жагсаалтад «文法» гэж харагдана. */
    if (mondai >= 7 && mondai <= 9) q.sectionLabel = "文法";
  }
}

const finalQs = grabArray(read(FILES.final), "QUESTIONS") as RawQ[];
const dokkaiQs = grabArray(read(FILES.dokkai), "QUESTIONS") as RawQ[];
const langQs = grabArray(read(FILES.lang), "QUESTIONS") as RawQ[];
const days = grabArray(read(FILES.days), "DAYS") as RawDay[];

const finalIds: string[] = [];
for (const q of finalQs) { addSource("final", [q]); }
/* Эхний багцын дарааллаас канон id-г гаргана. */
for (const q of finalQs) {
  const key = stemHash(q);
  const c = canonical.get(key);
  if (c) finalIds.push(c.id);
}
addSource("dokkai", dokkaiQs);
addSource("lang", langQs);
for (const d of days) addSource(`day${d.day}`, d.questions, d.day);

const resolve = (raw: RawQ) => {
  if (raw.uid && alias.has(raw.uid)) return alias.get(raw.uid)!;
  return canonical.get(stemHash(raw))?.id ?? null;
};
const dokkaiIds = dokkaiQs.map(resolve).filter((x): x is string => !!x);
const langIds = langQs.map(resolve).filter((x): x is string => !!x);
const bootcamp = days.map((d) => ({
  day: d.day,
  shortTitle: sanitize(d.shortTitle),
  fullTitle: sanitize(d.fullTitle),
  goal: sanitize(d.goal),
  passTargetPct: d.passTargetPct,
  timeMin: d.timeMin,
  listeningTask: sanitize(d.listeningTask),
  questionIds: [...new Set(d.questions.map(resolve).filter((x): x is string => !!x))],
}));

const bank = [...canonical.values()].sort((a, b) => a.mondai - b.mondai || a.id.localeCompare(b.id));
const byId = new Map(bank.map((q) => [q.id, q]));
const missing = (ids: string[]) => ids.filter((id) => !byId.has(id));

/* Багц бүрийн хязгаарлагдсан оноо. */
const pack = (id: string, title: string, titleEn: string, desc: string, descEn: string, ids: string[], minutes: number) => ({
  id, level: "N2" as const, title, titleEn, desc, descEn, minutes,
  questionIds: [...new Set(ids.filter((x) => byId.has(x)))],
});

const manifest = {
  version: 1,
  generatedAt: new Date().toISOString(),
  provenance: {
    source: "original-n2-pack",
    reviewStatus: "pending_mn_review",
    note: "Original N2 prediction sets. No official past paper or third-party answer key is copied.",
  },
  packs: [
    pack("final-2026-12", "2026.12 эцсийн таамаг · 75", "2026.12 final prediction · 75",
      "文字・語彙 30 · 文法 22 · 読解 23 — бүрэн цаасан шалгалтын загвар.",
      "30 vocabulary, 22 grammar, 23 reading — a full paper-style mock.", finalIds, 105),
    pack("dokkai-23", "読解 23 · уншлагын хурд", "Reading 23 · speed set",
      "問題10–14-ийн 23 асуулт — пассажтай хосолсон уншлага.",
      "23 reading questions across mondai 10–14 with passages.", dokkaiIds, 70),
    pack("lang-52", "言語知識 52 · ханз ба дүрэм", "Language knowledge 52",
      "問題1–9-ийн 52 асуулт — ханз, үг, дүрэм.",
      "52 vocabulary and grammar questions across mondai 1–9.", langIds, 60),
  ],
  bootcamp,
  counts: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, { ...v }])),
};

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/questions.json`, JSON.stringify(bank, null, 0) + "\n");
writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");

/* ── Тайлан ── */
console.log(`N2 банк: ${bank.length} өвөрмөц асуулт`);
for (const p of manifest.packs) console.log(`  ${p.id}: ${p.questionIds.length} асуулт`);
console.log("7 хоног:", bootcamp.map((d) => `D${d.day}=${d.questionIds.length}`).join(" "));
for (const [k, s] of Object.entries(stats)) {
  console.log(`  ${k.padEnd(7)} эх ${String(s.seen).padStart(3)} · давхардал ${String(s.duplicates).padStart(3)} · давхар сонголт ${s.dupOptions} · «N番» засвар ${s.numberFixes} · HTML ${s.htmlStripped} · хассан ${s.dropped}`);
}
const bad = [...missing(finalIds), ...missing(dokkaiIds), ...missing(langIds)];
if (bad.length) console.log(`⚠ дутуу id: ${bad.length}`);
if (warnings.length) {
  console.log("⚠ анхааруулга:");
  for (const w of warnings.slice(0, 20)) console.log("   " + w);
}
if (bad.length) process.exit(1);
