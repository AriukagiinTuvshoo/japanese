/**
 * ӨДРИЙН ХИЧЭЭЛИЙН ТӨЛӨВЛӨГӨӨ (React-гүй, цэвэр логик).
 * ------------------------------------------------------------------
 * Идэвхтэй curriculum (түвшин + хоног + эхэлсэн огноо) болон тухайн
 * түвшний БОДИТ контентоос өдөр бүрийн хичээлийг үүсгэнэ:
 *   - ханз, үг, дүрмийг хоногуудад жигд, давхардалгүй хуваана;
 *   - өмнөх өдрүүдээс давтлага (spaced review) нэмнэ;
 *   - өдөр бүрээр огноо, тоо гарна (хэвлэхэд ашиглана).
 *
 * Хиймэл контент үүсгэхгүй — зөвхөн `public/data` дотор байгаа мөрүүд.
 */
import type { Grammar, Kanji, Level, Vocab } from "./types";

export const COURSE_MIN_DAYS = 7;
export const COURSE_MAX_DAYS = 365;
export const COURSE_DEFAULT_DAYS = 60;
export const COURSE_DAY_MS = 86_400_000;

/** Давтлагад орох дээд хэмжээ — нэг хуудсанд багтахын тулд. */
export const REVIEW_VOCAB_MAX = 8;
export const REVIEW_KANJI_MAX = 3;

export interface CourseDay {
  day: number;
  /** Орон нутгийн огноо: YYYY-MM-DD */
  date: string;
  kanji: Kanji[];
  vocab: Vocab[];
  grammar: Grammar[];
  reviewVocab: Vocab[];
  reviewKanji: Kanji[];
}

/** 0/NaN/сөрөг утгыг 7–365 хоногийн хязгаарт оруулна. */
export function clampCourseDays(days: number): number {
  if (!Number.isFinite(days)) return COURSE_DEFAULT_DAYS;
  return Math.min(COURSE_MAX_DAYS, Math.max(COURSE_MIN_DAYS, Math.round(days)));
}

/**
 * Массивыг `days` хэсэгт жигд хуваана: эхний `n % days` хэсэг нэг нэмэгдэнэ.
 * Дараалал хадгалагдана, ямар ч мөр давхардахгүй, нийлбэр нь эх массив.
 */
export function splitEven<T>(arr: readonly T[], days: number): T[][] {
  const d = Math.max(1, Math.round(days));
  const n = arr.length;
  const out: T[][] = [];
  let start = 0;
  for (let i = 0; i < d; i++) {
    const size = Math.floor(n / d) + (i < n % d ? 1 : 0);
    out.push(arr.slice(start, start + size));
    start += size;
  }
  return out;
}

/** Орон нутгийн цагаар YYYY-MM-DD (UTC шилжилтээр өдөр солигдохгүй). */
export function isoLocalDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Тухайн өдрийн огноо: эхэлсэн өдрөөс (day-1) хоногоор урагшилна. */
export function courseDate(startedAt: number, day: number): string {
  const base = Number.isFinite(startedAt) && startedAt > 0 ? startedAt : Date.now();
  return isoLocalDate(base + (Math.max(1, Math.round(day)) - 1) * COURSE_DAY_MS);
}

/** Курсын нэг өдрийн агуулга — давтлагагүйгээр (тестэд хэрэгтэй). */
export interface CourseContent {
  kanji: Kanji[];
  vocab: Vocab[];
  grammar: Grammar[];
}

/**
 * Өдөр бүрийн хичээл. Өмнөх өдрийн сүүлийн үгс, 3 хоногийн өмнөх ханз
 * давтлагад орно — нэг өдрийн дотор өөрөө давхардахгүй.
 */
export function buildCourse(opts: {
  days: number;
  startedAt: number;
  kanji: readonly Kanji[];
  vocab: readonly Vocab[];
  grammar: readonly Grammar[];
}): CourseDay[] {
  // UI нь 7–365-ыг мөрддөг; энэ функц нь зөвхөн 1–365 хязгаартай
  // (тест/бусад дуудагч 4 хоногийн төлөвлөгөөг хүсчихвэл хүндэтгэнэ).
  const days = Math.min(COURSE_MAX_DAYS, Math.max(1, Math.round(opts.days) || COURSE_DEFAULT_DAYS));
  const kanji = splitEven(opts.kanji, days);
  const vocab = splitEven(opts.vocab, days);
  const grammar = splitEven(opts.grammar, days);

  const out: CourseDay[] = [];
  for (let i = 0; i < days; i++) {
    const prevVocab = i > 0 ? vocab[i - 1].slice(-REVIEW_VOCAB_MAX) : [];
    const oldKanji = i >= 3 ? kanji[i - 3].slice(-REVIEW_KANJI_MAX) : i > 0 ? kanji[i - 1].slice(-REVIEW_KANJI_MAX) : [];
    out.push({
      day: i + 1,
      date: courseDate(opts.startedAt, i + 1),
      kanji: kanji[i],
      vocab: vocab[i],
      grammar: grammar[i],
      reviewVocab: prevVocab,
      reviewKanji: oldKanji,
    });
  }
  return out;
}

export interface CourseDayCounts {
  kanji: number;
  vocab: number;
  grammar: number;
  review: number;
}

export function courseDayCounts(day: CourseDay): CourseDayCounts {
  return {
    kanji: day.kanji.length,
    vocab: day.vocab.length,
    grammar: day.grammar.length,
    review: day.reviewVocab.length + day.reviewKanji.length,
  };
}

/** Түвшний контентын нийт хэмжээ — «энэ түвшинд хэдэн мөр байна» гэж харуулна. */
export function levelTotals(level: Level, opts: { kanji: readonly Kanji[]; vocab: readonly Vocab[]; grammar: readonly Grammar[] }) {
  return {
    level,
    kanji: opts.kanji.length,
    vocab: opts.vocab.length,
    grammar: opts.grammar.length,
  };
}
