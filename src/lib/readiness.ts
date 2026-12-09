/**
 * JLPT БЭЛЭН БАЙДЛЫН ИНДЕКС (0–100) — нэг эх сурвалж.
 * ------------------------------------------------------------------
 * Гурван албан ёсны тулгуур дээр бодогдоно:
 *   · Хэлний мэдлэг (үг · ханз · дүрэм)
 *   · Уншлага
 *   · Сонсгол
 *
 * Оролт нь зөвхөн хэрэглэгчийн БОДИТ бичлэг: дасгал (`quizzes`), жишиг
 * шалгалтын хэсгүүд (`exams`), идэвхтэй алдаанууд (`mistakes`). Контент
 * хүрэлцээгүй тулгуур нь `hasData:false` болж, жин нь бусдад дахин хуваарилагдана
 * — «0%» гэж хуурай харуулахгүй. Энэ нь албан ёсны JLPT оноо БИШ.
 *
 * Идэвхтэй алдаа тулгуур бүрт шийтгэл (max 30%) өгнө: 2 pass хүртэл
 * давтагдаагүй зүйл бэлэн байдлыг бууруулна.
 */
import type { Doc, ExamRecord, Mistake, QuizRecord } from "./doc";
import type { Level } from "./types";
import { accuracy } from "./stats";
import { isMistakeActive, sectionOfKind } from "./mistakes";

export type PillarId = "language" | "reading" | "listening";

export interface ReadinessPillar {
  id: PillarId;
  /** 0–100 (дугуйрсан). */
  score: number;
  /** 0–1; өгөгдөл байхгүй бол null. */
  accuracy: number | null;
  correct: number;
  total: number;
  /** Энэ тулгуурын эзлэх жин (бусад нь байхгүй бол дахин хуваарилагдсан). */
  weight: number;
  hasData: boolean;
  /** Тулгуур дахь идэвхтэй алдааны тоо. */
  mistakes: number;
}

export interface ReadinessWeakSpot {
  id: PillarId;
  score: number;
  /** Шууд дасгал руу очих route (hash-гүй). */
  to: string;
}

export interface ReadinessTrendPoint {
  at: number;
  pct: number;
  total: number;
  max: number;
  mode?: "full" | "sprint";
}

export interface Readiness {
  level: Level;
  /** 0–100; өгөгдөлгүй бол 0 ба `hasData:false`. */
  score: number;
  pillars: ReadinessPillar[];
  weakSpots: ReadinessWeakSpot[];
  trend: ReadinessTrendPoint[];
  hasData: boolean;
}

/** Албан ёсны 3 тулгуурын жин (нийт 1). */
const WEIGHTS: Record<PillarId, number> = { language: 0.4, reading: 0.3, listening: 0.3 };
const ORDER: PillarId[] = ["language", "reading", "listening"];
/** Шалгалтын хэсгийн нэрээр тулгуур тодорхойлно (mn/en). */
function pillarOfSection(name: string): PillarId {
  const n = name.toLowerCase();
  if (n.includes("сонсгол") || n.includes("listening") || n.includes("聴解")) return "listening";
  /* N5/N4-ийн нэгдсэн «Хэлний мэдлэг · Уншлага» хэсэг — хэлний мэдлэгт тооцно. */
  if (n.includes("хэлний") || n.includes("language knowledge") || n.includes("言語知識")) return "language";
  if (n.includes("уншлага") || n.includes("reading") || n.includes("読解")) return "reading";
  return "language";
}

/** Дасгалын төрлөөр тулгуур. */
function pillarOfQuiz(kind: string): PillarId {
  if (kind === "reading") return "reading";
  if (kind === "vocab-listen" || kind === "listening") return "listening";
  return "language";
}

interface Tally { correct: number; total: number }
const addTally = (map: Map<PillarId, Tally>, id: PillarId, correct: number, total: number) => {
  if (total <= 0) return;
  const cur = map.get(id) ?? { correct: 0, total: 0 };
  cur.correct += Math.min(Math.max(0, correct), total);
  cur.total += total;
  map.set(id, cur);
};

/** Сүүлийн N шалгалт (тухайн түвшин) — trend болон тулгуурын оноонд. */
function recentExams(exams: ExamRecord[], level: Level, limit = 6): ExamRecord[] {
  return exams
    .filter((e) => e.level === level)
    .slice()
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}

/** Идэвхтэй алдааны тоо тулгуур тус бүрээр. */
export function pillarMistakes(mistakes: Mistake[]): Record<PillarId, number> {
  const out: Record<PillarId, number> = { language: 0, reading: 0, listening: 0 };
  for (const m of mistakes) {
    if (!isMistakeActive(m)) continue;
    const section = m.section ?? sectionOfKind(m.kind);
    const pillar: PillarId = section === "reading" ? "reading" : section === "listening" ? "listening" : "language";
    out[pillar] += 1;
  }
  return out;
}

/** Бэлэн байдлын индекс — зөвхөн тухайн түвшний бодит бичлэгээс. */
export function readiness(
  data: Pick<Doc, "exams" | "quizzes" | "mistakes">,
  level: Level,
): Readiness {
  const examTally = new Map<PillarId, Tally>();
  const quizTally = new Map<PillarId, Tally>();

  for (const e of recentExams(data.exams, level)) {
    for (const s of e.sections ?? []) addTally(examTally, pillarOfSection(s.name), s.correct, s.total);
  }
  const levelQuizzes = data.quizzes.filter((q) => q.level === level).slice(0, 80);
  for (const q of levelQuizzes as QuizRecord[]) addTally(quizTally, pillarOfQuiz(q.kind), q.correct, q.total);

  const mistakesByPillar = pillarMistakes(data.mistakes);
  const raw = ORDER.map((id) => {
    const exam = examTally.get(id);
    const quiz = quizTally.get(id);
    /* Шалгалт нь бодит шалгалтын нөхцөл тул 2 дахин жинтэй. */
    const correct = (exam?.correct ?? 0) + (quiz?.correct ?? 0);
    const total = (exam?.total ?? 0) + (quiz?.total ?? 0);
    const acc = total > 0 ? accuracy(correct, total) : null;
    const penalty = Math.min(0.3, mistakesByPillar[id] * 0.02);
    const score = acc === null ? 0 : Math.max(0, Math.min(100, Math.round(acc * 100 * (1 - penalty))));
    return { id, acc, correct, total, score, hasData: acc !== null, mistakes: mistakesByPillar[id] };
  });

  const available = raw.filter((p) => p.hasData);
  const weightSum = available.reduce((a, p) => a + WEIGHTS[p.id], 0);
  const pillars: ReadinessPillar[] = raw.map((p) => ({
    id: p.id,
    score: p.score,
    accuracy: p.acc,
    correct: p.correct,
    total: p.total,
    hasData: p.hasData,
    mistakes: p.mistakes,
    weight: p.hasData && weightSum > 0 ? WEIGHTS[p.id] / weightSum : 0,
  }));

  const score = available.length
    ? Math.round(pillars.reduce((a, p) => a + p.score * p.weight, 0))
    : 0;

  const weakSpots: ReadinessWeakSpot[] = pillars
    .filter((p) => p.hasData)
    .slice()
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((p) => ({
      id: p.id,
      score: p.score,
      to: p.id === "reading"
        ? `reading?level=${level}`
        : p.id === "listening"
          ? `listening?level=${level}`
          : `grammar?level=${level}`,
    }));

  const trend: ReadinessTrendPoint[] = recentExams(data.exams, level, 8)
    .slice()
    .sort((a, b) => a.at - b.at)
    .map((e) => ({
      at: e.at,
      total: e.total,
      max: e.max,
      pct: e.max > 0 ? Math.round((e.total / e.max) * 100) : 0,
      mode: e.mode,
    }));

  return { level, score, pillars, weakSpots, trend, hasData: available.length > 0 };
}

/** Тулгуурын монгол нэр — UI болон focus-д нэг эх сурвалж. */
export const PILLAR_KEY: Record<PillarId, "readinessLang" | "readinessReading" | "readinessListening"> = {
  language: "readinessLang",
  reading: "readinessReading",
  listening: "readinessListening",
};
