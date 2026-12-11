/**
 * N2 БАГЦЫН ЦӨМ — схемийн шалгалт, жинтэй оноо, дүн шинжилгээний дүрэм.
 * ---------------------------------------------------------------------
 * Энэ файл React-гүй тул unit тестлэхэд хялбар. Импортын скрипт болон
 * `data:lint` хоёулаа ижил дүрмийг (`validatePackQuestion`) ашиглана.
 */
import type { Level } from "./types";
import type { Question } from "./study";

export type PackSection = "lang" | "reading";
export type PackBucket = PackSection | "listening";

export interface PackVocabHint {
  id: string;
  w: string;
  r: string;
  mn: string;
}
export interface PackKanjiHint {
  c: string;
  on?: string;
  kun?: string;
  mn: string;
}
export interface PackExplanation {
  core: string;
  rationale?: string;
  keyPoint?: string;
  distractors?: string[];
  vocab: PackVocabHint[];
  kanji: PackKanjiHint[];
}

export interface PackQuestion {
  id: string;
  jlptLevel: "N2";
  section: PackSection;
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
  explanation: PackExplanation;
  source: "original-n2-pack";
  reviewStatus: "pending_mn_review";
}

export interface PackMeta {
  id: string;
  level: "N2";
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  minutes: number;
  questionIds: string[];
}

export interface BootcampDayMeta {
  day: number;
  shortTitle: string;
  fullTitle: string;
  goal: string;
  passTargetPct: number;
  timeMin: number;
  listeningTask: string;
  questionIds: string[];
}

export interface N2Manifest {
  version: number;
  generatedAt: string;
  provenance: { source: string; reviewStatus: string; note: string };
  packs: PackMeta[];
  bootcamp: BootcampDayMeta[];
  counts: Record<string, Record<string, number>>;
}

/** Прототипийн оноо тооцогчоос авсан реалист Mondai жин. */
export const MONDAI_WEIGHT: Record<number, number> = {
  1: 1.0, 2: 1.0, 3: 1.0, 4: 1.2, 5: 1.2, 6: 1.5, 7: 1.2, 8: 1.5, 9: 1.4,
  10: 2.0, 11: 2.8, 12: 3.5, 13: 4.0, 14: 3.5, 15: 1.2,
};

/** 聴解 問題1–5-ийн жин ба асуултын тоо (гараар оруулах тооцогчид). */
export const LISTENING_MONDAI = [
  { id: 1, label: "聴解 問題1", weight: 2.2, count: 5 },
  { id: 2, label: "聴解 問題2", weight: 2.2, count: 6 },
  { id: 3, label: "聴解 問題3", weight: 2.2, count: 5 },
  { id: 4, label: "聴解 問題4", weight: 1.2, count: 11 },
  { id: 5, label: "聴解 問題5", weight: 3.0, count: 4 },
] as const;

export interface SectionScore {
  key: PackBucket;
  correct: number;
  total: number;
  weightedOk: number;
  weightedTotal: number;
  /** 0–60 хэмжээст оноо. */
  score: number;
  /** Албан ёсны хэсгийн босго (19). */
  cutoff: number;
  passed: boolean;
}

export interface WeightedResult {
  sections: SectionScore[];
  total: number;
  max: number;
  passed: boolean;
  failedSections: PackBucket[];
}

/** Хэсгийн босго: N5/N4-д 38/120, N3–N1-д 19/60 (албан ёсны бүтэц). */
export function sectionCutoff(level: Level): number {
  return level === "N5" || level === "N4" ? 38 : 19;
}
/** Албан ёсны нийт тэнцэх оноо (180-аас). */
export const OFFICIAL_PASS_TOTAL: Record<Level, number> = {
  N1: 100, N2: 90, N3: 95, N4: 90, N5: 80,
};

/** Нийт тэнцэх оноо — түвшин бүрийн албан ёсны босго. */
export function totalCutoff(level: Level): number {
  return OFFICIAL_PASS_TOTAL[level];
}
/** Хэсгийн дээд оноо — N5/N4-ийн нэгдсэн хэсэг 120. */
export function sectionMax(level: Level, bucket: PackBucket): number {
  if (bucket === "listening") return 60;
  return level === "N5" || level === "N4" ? 120 : 60;
}

/**
 * Жинтэй оноо: хэсгийн жингийн хувийг 60 (эсвэл N5/N4-д 120) болгож дугуйлна.
 * `Math.round` нь албан ёсны scaled score биш, тогтвортой тооцоо.
 */
export function weightedSection(
  level: Level,
  bucket: PackBucket,
  weightedOk: number,
  weightedTotal: number,
  correct = 0,
  total = 0,
): SectionScore {
  const max = sectionMax(level, bucket);
  const score = weightedTotal > 0 ? Math.round((weightedOk / weightedTotal) * max) : 0;
  const cutoff = sectionCutoff(level);
  return { key: bucket, correct, total, weightedOk, weightedTotal, score, cutoff, passed: score >= cutoff };
}

/** Асуултуудын зөв эсэхээр жинтэй оноог бодно. */
export function scoreWeighted(
  level: Level,
  items: { weight: number; bucket: PackBucket; correct: boolean }[],
): WeightedResult {
  const keys: PackBucket[] = ["lang", "reading", "listening"];
  const sections = keys.map((key) => {
    const rows = items.filter((i) => i.bucket === key);
    const wOk = rows.filter((i) => i.correct).reduce((a, i) => a + i.weight, 0);
    const wTot = rows.reduce((a, i) => a + i.weight, 0);
    return weightedSection(level, key, wOk, wTot, rows.filter((i) => i.correct).length, rows.length);
  });
  const total = sections.reduce((a, s) => a + s.score, 0);
  const max = sections.reduce((a, s) => a + sectionMax(level, s.key), 0);
  const failedSections = sections.filter((s) => s.weightedTotal > 0 && !s.passed).map((s) => s.key);
  return {
    sections,
    total,
    max,
    passed: total >= totalCutoff(level) && failedSections.length === 0,
    failedSections,
  };
}

/** IRT загварын бүдүүн итгэлийн интервал — ±4 оноо. */
export function estimateBand(score: number, band = 4): { low: number; high: number } {
  return { low: Math.max(0, Math.round(score - band)), high: Math.round(score + band) };
}

/** Асуултын Dux-ийн хариултын дугаар текстэд таарахгүй эсэх. */
export function optionNumberMismatch(text: string, correct: number): number[] {
  const bad: number[] = [];
  for (const m of text.matchAll(/([1-4])\s*番/g)) {
    if (Number(m[1]) !== correct) bad.push(Number(m[1]));
  }
  return bad;
}

const RAW_HTML = /<\/?(?:u|b|i|br|table|thead|tbody|tr|td|th|span|div|p|strong|em)\b[^>]*>/i;

/** Нэг асуултын бүтцийн алдаа — импорт ба `data:lint` хоёулаа ашиглана. */
export function validatePackQuestion(q: unknown, where = "pack"): string[] {
  const issues: string[] = [];
  if (!q || typeof q !== "object") return [`${where}: объект биш`];
  const p = q as Partial<PackQuestion>;
  const at = `${where}/${p.id ?? "?"}`;
  if (!p.id || typeof p.id !== "string") issues.push(`${at}: id хоосон`);
  if (p.jlptLevel !== "N2") issues.push(`${at}: jlptLevel N2 биш`);
  if (p.section !== "lang" && p.section !== "reading") issues.push(`${at}: section буруу`);
  if (!Number.isInteger(p.mondai) || !MONDAI_WEIGHT[p.mondai as number]) issues.push(`${at}: mondai буруу`);
  else if (p.weight !== MONDAI_WEIGHT[p.mondai as number]) issues.push(`${at}: жин mondai-тай таарахгүй`);
  if (!p.question || !String(p.question).trim()) issues.push(`${at}: асуулт хоосон`);
  if (!Array.isArray(p.options) || p.options.length !== 4) issues.push(`${at}: сонголт 4 биш`);
  else {
    const norm = p.options.map((o) => String(o).replace(/\s+/g, ""));
    if (new Set(norm).size !== norm.length) issues.push(`${at}: давхардсан сонголт`);
    if (norm.some((o) => !o)) issues.push(`${at}: хоосон сонголт`);
  }
  if (!Number.isInteger(p.correct) || (p.correct as number) < 1 || (p.correct as number) > 4) {
    issues.push(`${at}: correct 1..4 биш`);
  }
  if (!p.explanation?.core || !String(p.explanation.core).trim()) issues.push(`${at}: тайлбар хоосон`);
  const blob = JSON.stringify(p);
  if (RAW_HTML.test(blob)) issues.push(`${at}: raw HTML үлдсэн`);
  if (p.explanation?.core && typeof p.correct === "number") {
    if (optionNumberMismatch(p.explanation.core, p.correct).length) issues.push(`${at}: тайлбарын «N番» хариулттай зөрчилдөж байна`);
  }
  if (p.source !== "original-n2-pack") issues.push(`${at}: эх сурвалжийн шошго буруу`);
  if (p.reviewStatus !== "pending_mn_review") issues.push(`${at}: reviewStatus буруу`);
  return issues;
}

/** Бүх банкны алдаа — `data:lint`-д. */
export function validatePackBank(list: unknown): string[] {
  if (!Array.isArray(list)) return ["n2: банк массив биш"];
  const issues: string[] = [];
  const seen = new Set<string>();
  for (const [i, q] of list.entries()) {
    issues.push(...validatePackQuestion(q, `n2[${i}]`));
    const id = (q as PackQuestion)?.id;
    if (id && seen.has(id)) issues.push(`n2[${i}]: id давхардсан (${id})`);
    if (id) seen.add(id);
  }
  return issues;
}

/**
 * «🔍 Яагаад гэдгийг харах» хэзээ нээгдэх вэ.
 * Шалгалтын горимд илгээх хүртэл хатуу хаалттай; дасгал ба дараах хяналтад нээлттэй.
 */
export function analysisAllowed(mode: "exam" | "practice", submitted: boolean): boolean {
  return mode === "practice" || submitted;
}

/** Багц асуултыг QuizRunner-ийн `Question` болгоно. */
export function toExamQuestion(p: PackQuestion): Question {
  return {
    id: p.id,
    /* Хэсгийг kind дотор авч явна — Алдааны дэвтэр `sectionOfKind`-ээр
       ангилдаг тул уншлагын асуулт «үг» болж бичигдэхгүй. */
    kind: `n2-${p.section}-m${p.mondai}`,
    /* Алдааны түлхүүр нь асуултын өөрийн id — эхний үгийн id биш. */
    mistakeId: p.id,
    level: "N2",
    prompt: p.question,
    promptSub: p.mondaiLabel,
    passage: p.passage ? p.passage.split("\n").filter(Boolean) : undefined,
    options: p.options,
    answer: p.correct - 1,
    explain: p.explanation.core,
    refId: p.explanation.vocab[0]?.id,
    section: p.sectionLabel,
    analysis: {
      ...p.explanation,
      weight: p.weight,
      bucket: p.section,
      mondai: p.mondai,
      targetWord: p.targetWord,
    },
  };
}
