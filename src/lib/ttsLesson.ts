/**
 * TTS СОНСГОЛЫН ХИЧЭЭЛ — SCHEMA, GATE, SCORING (цэвэр логик).
 * ------------------------------------------------------------------
 * `content/tts/listening-lessons.json` (эх) → `scripts/listening-tts.mjs`
 * (Phase 2 gate-ээр шалгаж, `public/data/listening/lessons.json` үүсгэнэ) →
 * энэ модуль (schema, харагдах байдал, оноо) → `ListeningList/Detail`.
 *
 * ЧУХАЛ: `verified` гэдэг нь зөвхөн Phase 2-ын хүний шийдвэрээр батлагдсан
 * үгстэй хичээл. Энэ модуль хэзээ ч `verified`-ыг өөрөө зохиохгүй: gate
 * `readyForTts` биш эсвэл бүх ref approved биш бол `demo` болгож бууруулна.
 */

export type ListenLevel = "N5" | "N4" | "N3" | "N2" | "N1";
export type ListeningMode = "blind" | "script" | "translation";
export type LessonStatus = "verified" | "ready" | "demo";

export const LISTENING_MODES: { id: ListeningMode; label: string; jp: string }[] = [
  { id: "blind", label: "Скриптгүй", jp: "耳だけ" },
  { id: "script", label: "Япон скрипт", jp: "スクリプト" },
  { id: "translation", label: "Орчуулгатай", jp: "翻訳" },
];

/** 0.75× / 1.0× / 1.15× — player-ийн зөвшөөрөгдөх хурд. */
export const LISTENING_SPEEDS = [0.75, 1, 1.15] as const;
export type ListeningSpeed = (typeof LISTENING_SPEEDS)[number];

export interface TtsLine {
  jp: string;
  mn: string;
  /** `{漢字|かんじ}` хэлбэрийн фуригана — UI нь задалж харуулна. */
  furigana?: string | null;
  /** Build-ийн цэвэрлэсэн TTS текст (ruby, илүү зайгүй). Байхгүй бол `jp`-ээс задална. */
  ttsText?: string | null;
  /** Урьдчилан үүсгэсэн статик аудио (байвал Web Speech-ийн оронд). */
  audioSrc?: string | null;
}

export interface TtsQuestion {
  q: string;
  mn?: string | null;
  opts: string[];
  a: number;
  why?: string | null;
}

export interface TtsVocabRef {
  id: string;
  w: string;
  r: string;
  lvl: ListenLevel;
  mn: string;
  /** Phase 2-ын хүний шийдвэр (approved/edited) — хэш таарсан эсэх. */
  approved: boolean;
}

export interface TtsLesson {
  id: string;
  level: ListenLevel;
  titleJp: string;
  titleMn: string;
  topic: string;
  minutes: number;
  /** Нийт аудио урт (секунд) — TTS-ээс тооцсон estimate. */
  durationSec: number;
  audioSrc?: string | null;
  lines: TtsLine[];
  questions: TtsQuestion[];
  vocab: TtsVocabRef[];
  /** Генератор бичсэн төлөв; UI нь `effectiveStatus()`-оор дахин шалгана. */
  reviewStatus: LessonStatus;
  gate: { refs: number; approved: number };
}

export interface ListeningGate {
  readyForTts: boolean;
  approved: number;
  total: number;
}

export interface ListeningLibrary {
  version: 1;
  generatedFrom: string;
  gate: ListeningGate;
  counts: { lessons: number; verified: number; demo: number };
  lessons: TtsLesson[];
}

export interface LessonValidation {
  errors: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string" && v.trim() !== "";
const LEVELS: ListenLevel[] = ["N5", "N4", "N3", "N2", "N1"];

/** Эх JSON-ийн нэг хичээлийг шалгана. Алдааны текст нь MN. */
export function validateLesson(raw: unknown, index = 0): LessonValidation {
  const errors: string[] = [];
  if (!isObject(raw)) return { errors: [`lessons[${index}]: object байх ёстой`] };
  const where = `lessons[${index}]${str(raw.id) ? ` (${String(raw.id)})` : ""}`;
  if (!str(raw.id)) errors.push(`${where}.id: хоосон`);
  else if (!/^listen-[a-z0-9-]+$/.test(String(raw.id))) errors.push(`${where}.id: «listen-…» хэлбэртэй байх ёстой`);
  if (!LEVELS.includes(raw.level as ListenLevel)) errors.push(`${where}.level: N5–N1 байх ёстой`);
  for (const key of ["titleJp", "titleMn", "topic"] as const) {
    if (!str(raw[key])) errors.push(`${where}.${key}: хоосон`);
  }
  if (typeof raw.minutes !== "number" || !(raw.minutes > 0)) errors.push(`${where}.minutes: эерэг тоо байх ёстой`);

  const lines = Array.isArray(raw.lines) ? raw.lines : [];
  if (lines.length < 2 || lines.length > 12) errors.push(`${where}.lines: 2–12 мөр байх ёстой`);
  lines.forEach((line, i) => {
    if (!isObject(line)) { errors.push(`${where}.lines[${i}]: object байх ёстой`); return; }
    if (!str(line.jp)) errors.push(`${where}.lines[${i}].jp: хоосон`);
    if (!str(line.mn)) errors.push(`${where}.lines[${i}].mn: хоосон`);
  });

  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  if (questions.length < 2 || questions.length > 3) errors.push(`${where}.questions: 2–3 асуулт байх ёстой`);
  questions.forEach((q, i) => {
    if (!isObject(q)) { errors.push(`${where}.questions[${i}]: object байх ёстой`); return; }
    if (!str(q.q)) errors.push(`${where}.questions[${i}].q: хоосон`);
    const opts = Array.isArray(q.opts) ? q.opts : [];
    if (opts.length !== 3) errors.push(`${where}.questions[${i}].opts: яг 3 сонголт`);
    if (opts.some((o) => !str(o))) errors.push(`${where}.questions[${i}].opts: хоосон сонголт`);
    if (typeof q.a !== "number" || q.a < 0 || q.a >= opts.length) errors.push(`${where}.questions[${i}].a: 0–2`);
    if (!str(q.why)) errors.push(`${where}.questions[${i}].why: монгол тайлбар заавал`);
  });

  const refs = Array.isArray(raw.vocabRefs) ? raw.vocabRefs : [];
  if (refs.length < 1) errors.push(`${where}.vocabRefs: дор хаяж 1 Golden Set үг`);
  if (refs.some((r) => !str(r))) errors.push(`${where}.vocabRefs: зөвхөн string id`);
  if (new Set(refs).size !== refs.length) errors.push(`${where}.vocabRefs: давхардсан id`);

  return { errors };
}

/**
 * Хадгалсан `reviewStatus`-ыг итгэхгүй, gate-ээс дахин бодно.
 * — бүх ref approved + gate бэлэн → verified
 * — бүх ref approved, gate бэлэн биш → ready
 * — бусад → demo (хэзээ ч verified болохгүй)
 */
export function effectiveStatus(
  lesson: Pick<TtsLesson, "reviewStatus" | "gate">,
  gate: Pick<ListeningGate, "readyForTts">,
): LessonStatus {
  const allApproved = lesson.gate.refs > 0 && lesson.gate.approved === lesson.gate.refs;
  if (!allApproved) return "demo";
  return gate.readyForTts ? "verified" : "ready";
}

export const isHumanVerified = (lesson: TtsLesson, gate: ListeningGate): boolean =>
  effectiveStatus(lesson, gate) === "verified";

/** Schema алдаатай хичээлийг хасаж, gate-ээр төлөвийг дахин ононо. */
export function normalizeLibrary(raw: unknown): { library: ListeningLibrary | null; errors: string[] } {
  if (!isObject(raw) || !Array.isArray(raw.lessons) || !isObject(raw.gate)) {
    return { library: null, errors: ["library: version/lessons/gate бүтэц дутуу"] };
  }
  const errors: string[] = [];
  const gate: ListeningGate = {
    readyForTts: raw.gate.readyForTts === true,
    approved: Number(raw.gate.approved) || 0,
    total: Number(raw.gate.total) || 0,
  };
  const lessons: TtsLesson[] = [];
  raw.lessons.forEach((lesson, i) => {
    const v = validateLesson(lesson, i);
    if (v.errors.length) { errors.push(...v.errors); return; }
    const l = lesson as unknown as TtsLesson;
    lessons.push({ ...l, reviewStatus: effectiveStatus(l, gate) });
  });
  return {
    library: {
      version: 1,
      generatedFrom: typeof raw.generatedFrom === "string" ? raw.generatedFrom : "",
      gate,
      counts: {
        lessons: lessons.length,
        verified: lessons.filter((l) => l.reviewStatus === "verified").length,
        demo: lessons.filter((l) => l.reviewStatus !== "verified").length,
      },
      lessons,
    },
    errors,
  };
}

/** Жагсаалтад харагдах дараалал: verified эхэнд, дараа нь түвшин, id. */
export function visibleLessons(library: ListeningLibrary, opts: { level?: ListenLevel | "all"; q?: string } = {}) {
  const needle = (opts.q ?? "").trim().toLowerCase();
  return library.lessons
    .filter((l) => !opts.level || opts.level === "all" || l.level === opts.level)
    .filter((l) => !needle || [l.titleJp, l.titleMn, l.topic].some((x) => x.toLowerCase().includes(needle)))
    .slice()
    .sort((a, b) => {
      const rank = (l: TtsLesson) => (l.reviewStatus === "verified" ? 0 : 1);
      return rank(a) - rank(b) || a.level.localeCompare(b.level) || a.id.localeCompare(b.id);
    });
}

/** Ойлголтын оноо. Асуулт бүр нэг л удаа хариулагдана (UI). */
export function scoreQuiz(
  answers: readonly (number | null)[],
  questions: readonly TtsQuestion[],
): { correct: number; total: number; pct: number; passed: boolean } {
  const total = questions.length;
  const correct = questions.reduce((a, q, i) => a + (answers[i] === q.a ? 1 : 0), 0);
  return { correct, total, pct: total ? correct / total : 0, passed: total > 0 && correct / total >= 0.5 };
}

/** Хурдыг зөвшөөрөгдсөн утга руу ойртуулна (URL/localStorage-оос ирэхэд). */
export function normalizeSpeed(value: number | string | null | undefined): ListeningSpeed {
  if (value === null || value === undefined || value === "") return 1;
  const n = typeof value === "string" ? Number.parseFloat(value) : Number(value);
  if (!Number.isFinite(n)) return 1;
  return LISTENING_SPEEDS.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), 1);
}

/** Дараагийн хурд (товчны эргэлт): 0.75 → 1 → 1.15 → 0.75. */
export function nextSpeed(current: ListeningSpeed): ListeningSpeed {
  const i = LISTENING_SPEEDS.indexOf(current);
  return LISTENING_SPEEDS[(i + 1) % LISTENING_SPEEDS.length];
}

/** Режимээс юу харуулахыг тодорхойлно. Blind горимд япон текст ч нуугдана. */
export function modeVisible(mode: ListeningMode): { jp: boolean; furigana: boolean; mn: boolean } {
  if (mode === "blind") return { jp: false, furigana: false, mn: false };
  if (mode === "script") return { jp: true, furigana: true, mn: false };
  return { jp: true, furigana: true, mn: true };
}

/** Мөрийн индекс — хязгаарт баригдана (scrubber, J/K). */
export function clampLine(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(index)));
}

/** Прогресс хувь — сонсож буй мөрөөр. */
export function lineProgress(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(1, Math.max(0, (index + 1) / count));
}
