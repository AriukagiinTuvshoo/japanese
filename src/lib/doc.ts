/**
 * БАРИМТЫН СХЕМ — хэрэглэгчийн бүх ахицын хэлбэр.
 * ------------------------------------------------------------------
 * Энэ файл зөвхөн төрөл, анхны утга, хувилбарын дугаарыг агуулна. Унших,
 * бичих, шилжүүлэх (migrate) логик `storage.ts`-д байна — ингэснээр React-гүй
 * тестлэх боломжтой хэвээр үлдэнэ.
 */
import type { Card } from "./srs";
import type { Language } from "./i18n";
import type { Level } from "./types";

/** Хадгалагдсан баримтын одоогийн схем хувилбар. */
export const SCHEMA_VERSION = 7;

/** Картын урд талын чиглэл. */
export type Direction = "jp-mn" | "mn-jp" | "listen" | "write";

/** Үнэлгээний горим — 4 түвшний SRS эсвэл «мэднэ / мэдэхгүй» 2 товч. */
export type GradingMode = "srs" | "binary";

/** Flashcard сессийн тохиргоо — reload хийсний дараа хэвээр үлдэнэ. */
export interface SessionPrefs {
  grading: GradingMode;
  direction: Direction;
  count: number;
  onlyDue: boolean;
}

/** Quiz-ийн санал болгох асуултын тоонууд — UI болон хадгалалт хамт ашиглана. */
export const QUIZ_COUNTS = [10, 15, 20, 30, 50] as const;

/** Quiz тохиргоо — reload/буцаалтын дараа хэвээр үлдэнэ. */
export interface QuizPrefs {
  count: number;
}

export type ExamMode = "full" | "sprint";
export type ExamVerdict = "pass" | "borderline" | "at-risk";

/** Debrief-ийн нэг асуултын товч — export/import-д normalize хийнэ. */
export interface ExamReviewItem {
  /** Хэсгийн id (`lang`, `read`, `listen`, `sprint-star`). */
  sid: string;
  prompt: string;
  given: string;
  correct: string;
  explain?: string;
  flagged: boolean;
  spentMs: number;
  ok: boolean;
  /** `★` од дараалах асуулт — debrief-д тэмдэглэнэ. */
  star?: boolean;
}

export interface ExamRecord {
  id: string;
  level: Level;
  at: number;
  sections: { name: string; correct: number; total: number; score: number; max: number }[];
  total: number;
  max: number;
  passed: boolean;
  minutes: number;
  mock: boolean;
  /** `full` = бүтэн симуляц, `sprint` = хэсэгчилсэн давтлага. Хуучин бичлэгт байхгүй. */
  mode?: ExamMode;
  sprint?: string;
  verdict?: ExamVerdict;
  /** Асуулт тус бүрийн товч — debrief болон түүхийн дэлгэрэнгүйд. */
  review?: ExamReviewItem[];
}

export interface QuizRecord {
  at: number;
  kind: string;
  level: Level;
  correct: number;
  total: number;
  minutes: number;
}

/** Алдааны хэсэг — JLPT-ийн 3 тулгуур ба Алдааны дэвтрийн шүүлтүүр. */
export type MistakeSection = "vocab" | "kanji" | "grammar" | "reading" | "listening";
/** Алдаа хаанаас бүртгэгдсэн — эх сурвалжийг тодорхой харуулна. */
export type MistakeSource = "quiz" | "exam" | "sprint" | "reading" | "listening" | "srs";
/** 1 товчлолын алдааны шалтгаан. */
export type MistakeReason = "vocab" | "grammar" | "kanji" | "time" | "listening";

export interface Mistake {
  id: string;
  kind: string;
  level: Level;
  prompt: string;
  answer: string;
  given: string;
  note?: string;
  at: number;
  /** Нийт хэдэн удаа буруу хариулсан — зөвхөн өснө (merge-д max). */
  count: number;
  /** Сүүлд алдсан цаг — `at`-тай ижил; тусдаа талбар нь ирээдүйн migration-д. */
  last?: number;
  /** Хэдэн удаа «Ойлголоо» дарсан — monotonic counter, merge-д max.
   *  Үлдсэн давталт = `count - resolved`. Хуучин өгөгдөлд байхгүй (0). */
  resolved?: number;
  /** Дараалсан зөв re-test — 2 хүрэхэд идэвхтэй дараалалаас гарна. */
  passes?: number;
  /** Тухайн хэсэг — `Үг·Ханз`, `Дүрэм`, `Уншлага`, `Сонсгол`. */
  section?: MistakeSection;
  /** Эх сурвалж: шалгалт, sprint, дасгал, уншлага, сонсгол, SRS. */
  source?: MistakeSource;
  /** Сонголтот алдааны шалтгаан (заавал биш). */
  reason?: MistakeReason;
  /** Re-test-д зориулсан сонголтын snapshot — контент дахин ачаалахгүй. */
  options?: string[];
  answerIndex?: number;
  explain?: string;
}

/** Шинэ алдаа бүртгэх оролт — цаг/тоо нь store-оос бодогдоно. */
export type MistakeInput = Omit<Mistake, "at" | "count" | "resolved" | "passes">;

export interface Profile {
  name: string;
  current: Level | "zero";
  target: Level;
  examDate: string;
  dailyGoal: number;
  newPerDay: number;
  furigana: boolean;
  rate: number;
  onboarded: boolean;
  theme: "light" | "sepia";
  romaji: boolean;
  /** UI and learning-content language. Stored with the profile and synced. */
  language: Language;
  /** Flashcard сессийн тохиргоо (чиглэл, тоо, зөвхөн хугацаа дууссан, үнэлгээний горим). */
  session: SessionPrefs;
  /** Quiz-ийн тохиргоо (асуултын тоо). */
  quiz: QuizPrefs;
}

export interface ActivityDay {
  xp: number;
  min: number;
  /** Шинэ карт (SRS-ийн давталт биш). */
  newCards: number;
  /** Шинэ картын тоо түвшин тус бүрээр — plan-ийн өдрийн явцыг түвшинд хязгаарлана.
   *  Хуучин өгөгдөлд байхгүй; байхгүй бол ямар ч түвшинд таамаглаж хамааруулахгүй. */
  newByLevel?: Partial<Record<Level, number>>;
  reviews: number;
  correct: number;
  total: number;
  /** Өнөөдөр дуусгасан дүрэм/уншлага/сонсгол — зорилгын явцыг бодитоор харуулна. */
  grammar: number;
  reading: number;
  listening: number;
}

export interface CurriculumState {
  level: Level;
  days: number;
  startedAt: number;
  /** day → дууссан эсэх */
  done: Record<number, { at: number; vocab: number; kanji: number; grammar: number; reading: number; listening: number }>;
}

export interface Doc {
  /** Схем хувилбар — `SCHEMA_VERSION`-той тулгана. */
  v: number;
  profile: Profile;
  srs: Record<string, Card>;
  /** ханз бичих дасгалын үр дүн */
  writing: Record<string, { best: number; tries: number; at: number }>;
  /** хэрэглэгчийн өөрийн мнемоник */
  mnemonics: Record<string, string>;
  /** Номын мөр бүрийн тэмдэглэл: `k:漢` / `v:<id>` / `g:<id>` → текст. */
  bookNotes?: Record<string, string>;
  /** Номын мөр «суралцсан» тэмдэглэгээ: ижил түлхүүр → цаг. */
  bookDone?: Record<string, number>;
  /** таалагдсан үг/ханз/дүрэм */
  favorites: string[];
  grammarDone: string[];
  readingDone: string[];
  listeningDone: string[];
  kanaBest: number;
  exams: ExamRecord[];
  quizzes: QuizRecord[];
  placement?: { level: Level | "zero"; at: number; detail: Record<string, Level> };
  mistakes: Mistake[];
  activity: Record<string, ActivityDay>;
  xp: number;
  achievements: Record<string, number>;
  /**
   * Устгалын tombstone: түлхүүр (`f:<id>` / `g:<id>` / `m:<id>`) → устгасан цаг.
   * Merge-д хуучин snapshot устгасан мэдээллийг буцааж сэргээхээс хамгаална.
   * Хуучин өгөгдөлд байхгүй — normalize үед хоосон бол undefined.
   */
  deleted?: Record<string, number>;
  /** Дахин нэмэлтийн цаг (зөвхөн favorites/grammar): tombstone-той харьцуулна. */
  marked?: Record<string, number>;
  curriculum?: CurriculumState;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_PROFILE: Profile = {
  name: "",
  current: "zero",
  target: "N5",
  examDate: "",
  dailyGoal: 30,
  newPerDay: 12,
  furigana: true,
  rate: 0.95,
  onboarded: false,
  theme: "light",
  romaji: false,
  language: "mn",
  session: { grading: "srs", direction: "jp-mn", count: 20, onlyDue: false },
  quiz: { count: 15 },
};

export const emptyDay = (): ActivityDay => ({
  xp: 0, min: 0, newCards: 0, reviews: 0, correct: 0, total: 0,
  grammar: 0, reading: 0, listening: 0,
});

export function freshDoc(name = ""): Doc {
  return {
    v: SCHEMA_VERSION,
    profile: {
      ...DEFAULT_PROFILE,
      name,
      session: { ...DEFAULT_PROFILE.session },
      quiz: { ...DEFAULT_PROFILE.quiz },
    },
    srs: {},
    writing: {},
    mnemonics: {},
    favorites: [],
    grammarDone: [],
    readingDone: [],
    listeningDone: [],
    kanaBest: 0,
    exams: [],
    quizzes: [],
    mistakes: [],
    activity: {},
    xp: 0,
    achievements: {},
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
