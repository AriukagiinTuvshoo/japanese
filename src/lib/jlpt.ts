/**
 * JLPT ШАЛГАЛТЫН ЦӨМ — од дараалал, хэсгийн босго, pacing, sprint
 * ------------------------------------------------------------------
 * UI-ээс хамааралгүй цэвэр функцууд:
 *   · `★` од дараалах асуултын кодлол/үнэлгээ (4 хэсэг → 0..23 код),
 *   · JLPT-ийн 180 оноо ба хэсгийн доод оноо (19/60; N5/N4: 38/120 · 19/60),
 *   · Pass / Borderline / At-risk дүгнэлт — нийт хүрсэн ч хэсэг унасан тохиолдол,
 *   · асуулт тус бүрийн цаг ба зорилтот хурдны харьцуулалт,
 *   · 5–15 минутын хэсэгчилсэн sprint байгуулагч,
 *   · шалгалтын түүхийг (review, pacing) аюулгүй normalize хийх.
 *
 * Чухал: оноо нь «тооцоолсон» — JLPT-ийн бодит scaled score биш. Бид зөвхөн
 * албан ёсны бүтэц, босгыг дуурайж, үүнийг UI-д тодорхой хэлнэ.
 */
import type { ExamBlueprint, ExamSection, Question } from "./study";
import { buildQuiz } from "./study";
import type { Grammar, Level, Vocab, Kanji, ReadingPassage } from "./types";
import { LEVELS } from "./types";
import type { ExamMode, ExamRecord, ExamReviewItem, ExamVerdict } from "./doc";
import type { Language } from "./i18n";
import { shuffle } from "./data";

/* ─────────────── ★ Од дараалал ─────────────── */

/** 4 хэсгийн бүх эрэмбэ 24 — кодын муж 0..23. */
export const STAR_SLOTS = 4;

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

/** `[2,0,3,1]` → лексикографийн дугаар (0..23). */
export function encodeStarOrder(order: number[]): number {
  const n = order.length;
  let code = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (order[j] < order[i]) smaller++;
    code += smaller * factorial(n - 1 - i);
  }
  return code;
}

/** Кодоос эрэмбэ буцаана. Хязгаараас гарсан кодыг `[]` болгоно. */
export function decodeStarOrder(code: number, n = STAR_SLOTS): number[] {
  if (!Number.isInteger(code) || code < 0 || code >= factorial(n)) return [];
  const pool = Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  let rest = code;
  for (let i = 0; i < n; i++) {
    const block = factorial(n - 1 - i);
    const pick = Math.floor(rest / block);
    rest %= block;
    out.push(pool.splice(pick, 1)[0]);
  }
  return out;
}

/** 0..n-1 бүрэн, давхардалгүй эрэмбэ мөн эсэх. */
export function isStarOrder(order: number[], n = STAR_SLOTS): boolean {
  if (order.length !== n) return false;
  const seen = new Set<number>();
  for (const x of order) {
    if (!Number.isInteger(x) || x < 0 || x >= n || seen.has(x)) return false;
    seen.add(x);
  }
  return true;
}

/** Хариултын код зөв эрэмбэтэй таарч байна уу. */
export function starIsCorrect(correct: number[], code: number | null | undefined): boolean {
  if (code === null || code === undefined) return false;
  const given = decodeStarOrder(code, correct.length);
  return given.length === correct.length && given.every((v, i) => v === correct[i]);
}

/** Хариултыг хүн уншихаар: хэсгүүдийг эрэмбээр залгана. */
export function starOrderText(pieces: string[], code: number | null | undefined): string {
  const order = typeof code === "number" ? decodeStarOrder(code, pieces.length) : [];
  if (!order.length) return "—";
  return order.map((i) => pieces[i] ?? "").join("");
}

/* ─────────────── Өгүүлбэрийг 4 хэсэгт хуваах ─────────────── */

/** Хэсэг эхлэхэд тохиромжгүй тэмдэгт (жижиг кана, цэг таслал). */
const BAD_CHUNK_START = /^[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮー、。,.!?！？）」』]/;
/** Хэсэг эхлэхэд тохиромжтой бөөм/холбоос. */
const GOOD_CHUNK_START = /^[はがをにでとへもやのかたらばならを、]/;

/**
 * Япон өгүүлбэрийг 4 тэнцүү хэсэгт хуваана. Гаралт нь залгахад ЯГ эх
 * өгүүлбэр болно (фуригана `{}` markup агуулаагүй энгийн текст).
 * Хангалттай урт биш эсвэл аюултай бол `null`.
 */
export function chunkJapanese(sentence: string, n = STAR_SLOTS): string[] | null {
  const s = sentence.replace(/\s+/g, "").trim();
  if (s.length < 7 || s.length > 90) return null;
  if (n !== 4) return null;

  const targets = [1, 2, 3].map((k) => (s.length * k) / n);
  const candidates: number[] = [];
  for (let i = 2; i <= s.length - 2; i++) {
    const next = s.charAt(i);
    if (GOOD_CHUNK_START.test(next) && !BAD_CHUNK_START.test(next)) candidates.push(i);
    /* Цэг таслалын дараа шинэ өгүүлбэр эхэлнэ — зөвхөн дунд хэсэгт. */
    if (/[、。]/.test(s.charAt(i - 1)) && i < s.length - 2) candidates.push(i);
  }

  const uniq = [...new Set(candidates)].sort((a, b) => a - b);
  let best: number[] | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let a = 0; a < uniq.length; a++) {
    for (let b = a + 1; b < uniq.length; b++) {
      for (let c = b + 1; c < uniq.length; c++) {
        const cuts = [uniq[a], uniq[b], uniq[c]];
        const lens = [cuts[0], cuts[1] - cuts[0], cuts[2] - cuts[1], s.length - cuts[2]];
        if (lens.some((l) => l < 2)) continue;
        if (cuts.slice(1).some((pos) => BAD_CHUNK_START.test(s.charAt(pos)))) continue;
        const cost = cuts.reduce((sum, pos, i) => sum + Math.abs(pos - targets[i]), 0);
        if (cost < bestCost) { bestCost = cost; best = cuts; }
      }
    }
  }

  const cuts = best ?? fallbackCuts(s);
  if (!cuts) return null;
  const pieces = [
    s.slice(0, cuts[0]),
    s.slice(cuts[0], cuts[1]),
    s.slice(cuts[1], cuts[2]),
    s.slice(cuts[2]),
  ].filter((p) => p.length > 0);
  if (pieces.length !== n) return null;
  if (pieces.join("") !== s) return null;
  return pieces;
}

/** Тохиромжтой бөөм олдоогүй үед тэнцүү хуваалт — жижиг кана дээр тасахгүй. */
function fallbackCuts(s: string): number[] | null {
  const len = s.length;
  const cuts: number[] = [];
  for (let k = 1; k <= 3; k++) {
    let pos = Math.round((len * k) / 4);
    let guard = 0;
    while (pos >= 1 && pos <= len - 1 && BAD_CHUNK_START.test(s.charAt(pos)) && guard < 4) { pos++; guard++; }
    if (pos < 1 || pos > len - 1) return null;
    if (cuts.length && pos <= cuts[cuts.length - 1]) return null;
    cuts.push(pos);
  }
  return cuts;
}

/** Дүрмийн жишээнүүдээс `★` асуулт үүсгэнэ. */
export function buildStarQuestions(
  grammar: Grammar[],
  level: Level,
  count: number,
  language: Language = "mn",
): Question[] {
  if (count <= 0) return [];
  const pool = shuffle(grammar.filter((g) => g.lvl === level
    && (g.ex ?? []).some((e) => typeof e.ja === "string" && chunkJapanese(e.ja) !== null)));
  const out: Question[] = [];
  const used = new Set<string>();

  for (const g of pool) {
    if (out.length >= count) break;
    for (const ex of g.ex ?? []) {
      if (out.length >= count) break;
      const ja = ex.ja;
      if (typeof ja !== "string") continue;
      const chunks = chunkJapanese(ja);
      if (!chunks) continue;
      const display = shuffle([0, 1, 2, 3]);
      const options = display.map((i) => chunks[i]);
      /* Зөв эрэмбэ нь сонголтын индексээр: эхний хэсэг → дараагийн... */
      const correct = [0, 1, 2, 3].map((orig) => display.indexOf(orig));
      if (used.has(ja)) continue;
      used.add(ja);
      const translation = language === "en" ? (ex.en ?? ex.mn ?? "") : (ex.mn ?? ex.en ?? "");
      out.push({
        id: `star-${g.id}-${out.length}`,
        kind: "star",
        level: g.lvl,
        prompt: language === "en" ? "Place the four parts in the correct order" : "Дөрвөн хэсгийг зөв дараалаар байрлуул",
        /* Шалгалтын үед утгыг задруулахгүй — зөвхөн дүрмийн хэлбэр. */
        promptSub: g.p.trim(),
        options,
        answer: encodeStarOrder(correct),
        star: { answer: correct },
        explain: `${ja}${translation ? `\n${translation}` : ""}${g.note ? `\n${g.note}` : ""}`,
        section: language === "en" ? "Grammar" : "Дүрэм",
      });
    }
  }
  return out;
}

/* ─────────────── JLPT 180 оноо ба хэсгийн босго ─────────────── */

/** Албан ёсны нийт тэнцэх оноо (180-аас). */
export const JLPT_PASS_TOTAL: Record<Level, number> = {
  N5: 80, N4: 90, N3: 95, N2: 90, N1: 100,
};

/** Хэсгийн доод оноо — 60 оноотой хэсэгт 19 (JLPT 基準点). */
export const SECTION_MARK_RATIO = 19 / 60;

export const sectionMark = (max: number): number => Math.round(max * SECTION_MARK_RATIO);

/** 180 онооны хуваарилалт — blueprint-ийн хэсгүүдээс. */
export function jlptScale(bp: ExamBlueprint): { passTotal: number; totalMax: number; marks: number[] } {
  return {
    passTotal: bp.passTotal,
    totalMax: bp.sections.reduce((a, s) => a + s.max, 0),
    marks: bp.sections.map((s) => sectionMark(s.max)),
  };
}

export type VerdictInput = { name: string; nameEn?: string; correct: number; total: number; score: number; max: number };

export interface AssessedSection extends VerdictInput {
  mark: number;
  below: boolean;
  /** Хэсгийн босгоноос хэдэн оноогоор доош (0 = хүрсэн). */
  failBy: number;
}

export interface ExamAssessment {
  scale: "jlpt" | "section";
  level: Level;
  total: number;
  max: number;
  passTotal: number;
  sections: AssessedSection[];
  failed: AssessedSection[];
  passed: boolean;
  /** Нийт оноо хүрсэн ч нэг хэсэг босгоноос доош — тусдаа анхааруулга. */
  totalPassedSectionFailed: boolean;
  verdict: ExamVerdict;
}

const clampNum = (n: number) => (Number.isFinite(n) ? n : 0);

/** Pass / Borderline / At-risk дүгнэлт. */
export function verdictFor(
  total: number,
  passTotal: number,
  failed: AssessedSection[],
): ExamVerdict {
  const totalPassed = total >= passTotal;
  if (totalPassed && failed.length === 0) return "pass";
  /* Нийт оноо хүрсэн ч 1–2 хэсэг бага зэрэг (≤3 оноо) дутуу, эсвэл нийт нь
     босгоны 90%+ — дахин нэг оролдлогоор тэнцэх зайд байна. */
  const nearSection = failed.length > 0 && failed.every((f) => f.failBy <= 3);
  if ((totalPassed && nearSection) || (!totalPassed && total >= passTotal * 0.9)) return "borderline";
  return "at-risk";
}

/** Бүтэн шалгалтын дүгнэлт (180 оноо, хэсгийн босго). */
export function assessJlpt(level: Level, rows: VerdictInput[], totalOverride?: number): ExamAssessment {
  const sections: AssessedSection[] = rows.map((r) => {
    const mark = sectionMark(clampNum(r.max));
    const score = clampNum(r.score);
    return { ...r, mark, below: score < mark, failBy: Math.max(0, mark - score) };
  });
  const total = clampNum(totalOverride ?? sections.reduce((a, s) => a + s.score, 0));
  const max = sections.reduce((a, s) => a + s.max, 0);
  const passTotal = JLPT_PASS_TOTAL[level];
  const failed = sections.filter((s) => s.below);
  const passed = total >= passTotal && failed.length === 0;
  return {
    scale: "jlpt",
    level,
    total,
    max,
    passTotal,
    sections,
    failed,
    passed,
    totalPassedSectionFailed: total >= passTotal && failed.length > 0,
    verdict: verdictFor(total, passTotal, failed),
  };
}

/** Хэсэгчилсэн sprint-ийн дүгнэлт — зөвхөн тухайн хэсгийн босго. */
export function assessSprint(level: Level, row: VerdictInput): ExamAssessment {
  const mark = sectionMark(clampNum(row.max));
  const score = clampNum(row.score);
  const section: AssessedSection = { ...row, mark, below: score < mark, failBy: Math.max(0, mark - score) };
  const verdict: ExamVerdict = score >= mark ? "pass" : score >= mark * 0.8 ? "borderline" : "at-risk";
  return {
    scale: "section",
    level,
    total: score,
    max: section.max,
    passTotal: mark,
    sections: [section],
    failed: section.below ? [section] : [],
    passed: verdict === "pass",
    totalPassedSectionFailed: false,
    verdict,
  };
}

/* ─────────────── Pacing телеметр ─────────────── */

export interface PacingReport {
  minutes: number;
  count: number;
  /** Нэг асуултад оногдох зорилтот цаг. */
  targetMs: number;
  /** Асуултуудад зарцуулсан нийт цаг. */
  spentMs: number;
  /** Хэсгийн бүх хугацаа (зорилтот). */
  budgetMs: number;
  /** `spentMs - budgetMs` — эерэг бол хэтэрсэн. */
  deltaMs: number;
  onPace: boolean;
  /** Зорилтот хурдаас 1.5 дахин удаан асуултууд. */
  slow: number[];
  slowest: number | null;
}

export function pacingReport(
  minutes: number,
  count: number,
  spentMs: number[],
  slowFactor = 1.5,
): PacingReport {
  const safeCount = Math.max(1, count);
  const budgetMs = Math.max(0, minutes) * 60_000;
  const targetMs = Math.round(budgetMs / safeCount);
  const spent = spentMs.reduce((a, ms) => a + Math.max(0, clampNum(ms)), 0);
  const slow = spentMs
    .map((ms, i) => (ms > targetMs * slowFactor ? i : -1))
    .filter((i) => i >= 0);
  let slowest: number | null = null;
  spentMs.forEach((ms, i) => {
    if (slowest === null || ms > spentMs[slowest]) slowest = i;
  });
  return {
    minutes,
    count,
    targetMs,
    spentMs: spent,
    budgetMs,
    deltaMs: spent - budgetMs,
    onPace: spent <= budgetMs,
    slow,
    slowest,
  };
}

/** `372000` → `6:12` (минут:секунд). */
export function clock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/* ─────────────── Хэсэгчилсэн давтлага (sprint) ─────────────── */

export type SprintId = "kanji" | "usage" | "star" | "reading" | "listening";

export interface SprintDef {
  id: SprintId;
  jp: string;
  name: string;
  nameEn: string;
  desc: string;
  descEn: string;
  minutes: number;
  count: number;
  max: number;
}

export const SPRINTS: SprintDef[] = [
  {
    id: "kanji", jp: "漢字", name: "Ханз уншилга · бичлэг", nameEn: "Kanji reading & orthography",
    desc: "Ханзны уншилт ба бичлэгийн урхи — 6 мин", descEn: "Kanji readings and orthography traps — 6 min",
    minutes: 6, count: 8, max: 60,
  },
  {
    id: "usage", jp: "用法", name: "Ойролцоо утга · хэрэглээ", nameEn: "Paraphrase & usage",
    desc: "Өгүүлбэрийн контекстээс үг сонгох — 6 мин", descEn: "Pick the word that fits the context — 6 min",
    minutes: 6, count: 8, max: 60,
  },
  {
    id: "star", jp: "★", name: "Дүрэм · ★ од дараалал", nameEn: "Grammar · ★ star ordering",
    desc: "4 хэсгийг зөв дараалалд байрлуулах — 8 мин", descEn: "Put four parts in the right order — 8 min",
    minutes: 8, count: 8, max: 60,
  },
  {
    id: "reading", jp: "読解", name: "Хугацаатай уншлага", nameEn: "Timed reading",
    desc: "Эх уншиж, хугацаанд багтаан хариулах — 12 мин", descEn: "Read passages against the clock — 12 min",
    minutes: 12, count: 5, max: 60,
  },
  {
    id: "listening", jp: "聴解", name: "Сонсгол · TTS дасгал", nameEn: "Listening · TTS drill",
    desc: "Хөтчийн TTS-ээр сонсож хариулах — 6 мин", descEn: "Browser TTS listening drill — 6 min",
    minutes: 6, count: 8, max: 60,
  },
];

export interface SprintData {
  vocab: Vocab[];
  kanji: Kanji[];
  grammar: Grammar[];
  reading?: ReadingPassage[];
}

/** Sprint-ийн хэсэг ба асуултуудыг бүтээнэ. */
export function buildSprint(
  def: SprintDef,
  level: Level,
  data: SprintData,
  language: Language = "mn",
): { section: ExamSection; questions: Question[] } {
  const quiz = (mode: Parameters<typeof buildQuiz>[0]["mode"], count: number) =>
    buildQuiz({ mode, level, count, lang: language }, data).questions;

  let questions: Question[];
  switch (def.id) {
    case "kanji":
      questions = [...quiz("kanji-read", Math.ceil(def.count / 2)), ...quiz("vocab-read", Math.floor(def.count / 2))];
      break;
    case "usage":
      questions = [...quiz("vocab-fill", Math.ceil(def.count / 2)), ...quiz("vocab-jp-mn", Math.floor(def.count / 2))];
      break;
    case "star":
      questions = [...buildStarQuestions(data.grammar, level, Math.max(4, def.count - 2), language), ...quiz("grammar-mn", 2)];
      break;
    case "reading":
      questions = quiz("reading", def.count);
      break;
    case "listening":
      questions = quiz("vocab-listen", def.count);
      break;
    default:
      questions = [];
  }

  /* Давхардсан id хасч, sprint-ийн хэмжээнд таслана. */
  const seen = new Set<string>();
  const unique = questions.filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
  const finalQuestions = shuffle(unique).slice(0, def.count);
  const section: ExamSection = {
    id: `sprint-${def.id}`,
    name: def.name,
    nameEn: def.nameEn,
    jp: def.jp,
    count: finalQuestions.length,
    minutes: def.minutes,
    modes: def.id === "star" ? ["grammar-mn"] : def.id === "kanji" ? ["kanji-read", "vocab-read"] : def.id === "usage" ? ["vocab-fill", "vocab-jp-mn"] : def.id === "reading" ? ["reading"] : ["vocab-listen"],
    max: def.max,
  };
  return { section, questions: finalQuestions };
}

/* ─────────────── Шалгалтын түүхийн normalize ─────────────── */

const EXAM_MODES: ExamMode[] = ["full", "sprint"];
const VERDICTS: ExamVerdict[] = ["pass", "borderline", "at-risk"];

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
const int = (x: unknown, d: number) => (typeof x === "number" && Number.isInteger(x) ? x : d);
const str = (x: unknown, d: string) => (typeof x === "string" ? x : d);
const bool = (x: unknown, d: boolean) => (typeof x === "boolean" ? x : d);
const isLevel = (x: unknown): x is Level => typeof x === "string" && (LEVELS as string[]).includes(x);

/** Асуултын debit тэмдэглэлийг normalize хийнэ (export/import-д аюулгүй). */
export function normalizeExamReview(raw: unknown): ExamReviewItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ExamReviewItem[] = [];
  for (const item of raw.slice(0, 80)) {
    if (!isObj(item)) continue;
    const prompt = str(item.prompt, "").slice(0, 300);
    if (!prompt) continue;
    out.push({
      sid: str(item.sid, "").slice(0, 24),
      prompt,
      given: str(item.given, "—").slice(0, 200),
      correct: str(item.correct, "—").slice(0, 200),
      explain: str(item.explain, "").slice(0, 600) || undefined,
      flagged: bool(item.flagged, false),
      spentMs: Math.max(0, Math.min(3_600_000, int(item.spentMs, 0))),
      ok: bool(item.ok, false),
      star: bool(item.star, false) || undefined,
    });
  }
  return out.length ? out : undefined;
}

/** Шалгалтын нэг бичлэгийг normalize хийнэ. Хуучин бичлэг ч хүчинтэй. */
export function normalizeExamRecord(raw: unknown): ExamRecord | null {
  if (!isObj(raw) || typeof raw.id !== "string" || !raw.id) return null;
  if (!isLevel(raw.level)) return null;
  const sections = Array.isArray(raw.sections)
    ? raw.sections.filter(isObj).slice(0, 8).map((s) => ({
        name: str(s.name, "").slice(0, 80),
        correct: Math.max(0, int(s.correct, 0)),
        total: Math.max(0, int(s.total, 0)),
        score: Math.max(0, num(s.score, 0)),
        max: Math.max(0, num(s.max, 0)),
      }))
    : [];
  const mode = typeof raw.mode === "string" && (EXAM_MODES as string[]).includes(raw.mode)
    ? (raw.mode as ExamMode)
    : undefined;
  const verdict = typeof raw.verdict === "string" && (VERDICTS as string[]).includes(raw.verdict)
    ? (raw.verdict as ExamVerdict)
    : undefined;
  return {
    id: raw.id.slice(0, 64),
    level: raw.level,
    at: Math.max(0, num(raw.at, 0)),
    sections,
    total: Math.max(0, num(raw.total, 0)),
    max: Math.max(0, num(raw.max, 0)),
    passed: bool(raw.passed, false),
    minutes: Math.max(0, num(raw.minutes, 0)),
    mock: bool(raw.mock, false),
    mode,
    sprint: typeof raw.sprint === "string" ? raw.sprint.slice(0, 24) : undefined,
    verdict,
    review: normalizeExamReview(raw.review),
  };
}

/** Бүх түүхийг normalize: 60 бичлэг хүртэл, хамгийн сүүлийнх эхэнд. */
export function normalizeExamHistory(raw: unknown): ExamRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: ExamRecord[] = [];
  for (const item of raw.slice(0, 60)) {
    const rec = normalizeExamRecord(item);
    if (rec) out.push(rec);
  }
  return out;
}
