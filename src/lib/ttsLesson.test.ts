import { describe, expect, it } from "vitest";
import {
  LISTENING_SPEEDS, clampLine, effectiveStatus, isHumanVerified, lineProgress, modeVisible, nextSpeed,
  normalizeLibrary, normalizeSpeed, scoreQuiz, validateLesson, visibleLessons,
  type ListeningLibrary, type TtsLesson,
} from "./ttsLesson";

const lesson = (over: Partial<TtsLesson> = {}): TtsLesson => ({
  id: "listen-n5-test",
  level: "N5",
  titleJp: "テスト",
  titleMn: "Тест",
  topic: "Тест",
  minutes: 2,
  durationSec: 20,
  lines: [
    { jp: "{今日|きょう}は 晴れです。", mn: "Өнөөдөр цэлмэг байна.", furigana: "{今日|きょう}は 晴れです。" },
    { jp: "あしたは 雨です。", mn: "Маргааш бороотой." },
  ],
  questions: [
    { q: "今日は 何ですか。", opts: ["晴れ", "雨", "雪"], a: 0, why: "«晴れです»." },
    { q: "あしたは 何ですか。", opts: ["晴れ", "雨", "雪"], a: 1, why: "«雨です»." },
  ],
  vocab: [{ id: "v1", w: "今日", r: "きょう", lvl: "N5", mn: "өнөөдөр", approved: true }],
  reviewStatus: "demo",
  gate: { refs: 1, approved: 0 },
  ...over,
});

const libraryOf = (lessonList: TtsLesson[], gate: { readyForTts: boolean; approved: number; total: number }): ListeningLibrary => ({
  version: 1,
  generatedFrom: "test",
  gate,
  counts: {
    lessons: lessonList.length,
    verified: lessonList.filter((l) => l.reviewStatus === "verified").length,
    demo: lessonList.filter((l) => l.reviewStatus !== "verified").length,
  },
  lessons: lessonList,
});

describe("validateLesson", () => {
  it("хүчинтэй хичээлийг алдаагүй гэж үзнэ", () => {
    expect(validateLesson({ ...lesson(), vocabRefs: ["v1"] }).errors).toEqual([]);
  });

  it("асуултын тоо, сонголт, MN тайлбарыг шалгана", () => {
    const errors = validateLesson({
      ...lesson(),
      id: "bad",
      level: "N0",
      questions: [{ q: "", opts: ["a", "b"], a: 5 }],
      lines: [],
      vocabRefs: [],
    }).errors;
    expect(errors.join("\n")).toMatch(/id: «listen-…»/);
    expect(errors.join("\n")).toMatch(/level: N5–N1/);
    expect(errors.join("\n")).toMatch(/lines: 2–12/);
    expect(errors.join("\n")).toMatch(/questions: 2–3/);
    expect(errors.join("\n")).toMatch(/vocabRefs/);
  });

  it("жишээ дутуу MN-ыг барина", () => {
    const errors = validateLesson({ ...lesson(), lines: [{ jp: "あ", mn: "" }, { jp: "い", mn: "x" }], vocabRefs: ["v"] }).errors;
    expect(errors.some((e) => e.endsWith("lines[0].mn: хоосон"))).toBe(true);
  });
});

describe("Phase 2 gate — хэзээ ч хуурамч verified биш", () => {
  it("gate бэлэн биш бол бүх ref батлагдсан ч verified биш", () => {
    const l = lesson({ reviewStatus: "verified", gate: { refs: 2, approved: 2 } });
    expect(effectiveStatus(l, { readyForTts: false })).toBe("ready");
    expect(isHumanVerified(l, { readyForTts: false, approved: 0, total: 200 })).toBe(false);
  });

  it("ref батлагдаагүй бол хадгалсан verified-ыг demo болгож бууруулна", () => {
    const l = lesson({ reviewStatus: "verified", gate: { refs: 2, approved: 0 } });
    expect(effectiveStatus(l, { readyForTts: true })).toBe("demo");
  });

  it("gate готов + бүх ref approved → verified", () => {
    const l = lesson({ gate: { refs: 2, approved: 2 } });
    expect(effectiveStatus(l, { readyForTts: true })).toBe("verified");
    expect(isHumanVerified(l, { readyForTts: true, approved: 200, total: 200 })).toBe(true);
  });

  it("normalizeLibrary нь хоосон ref-тэй «verified»-ыг demo болгоно", () => {
    const raw = {
      version: 1,
      gate: { readyForTts: true, approved: 200, total: 200 },
      lessons: [{ ...lesson(), vocabRefs: ["v1"], reviewStatus: "verified", gate: { refs: 0, approved: 0 } }],
    };
    const { library, errors } = normalizeLibrary(raw);
    expect(errors).toEqual([]);
    expect(library?.lessons[0].reviewStatus).toBe("demo");
    expect(library?.counts.verified).toBe(0);
  });

  it("schema алдаатай хичээлийг сангаас хасна", () => {
    const raw = {
      version: 1,
      gate: { readyForTts: false, approved: 0, total: 200 },
      lessons: [{ ...lesson(), vocabRefs: [], questions: [] }],
    };
    const { library, errors } = normalizeLibrary(raw);
    expect(errors.length).toBeGreaterThan(0);
    expect(library?.lessons).toHaveLength(0);
  });
});

describe("visibleLessons", () => {
  const verified = lesson({ id: "listen-n5-a", reviewStatus: "verified", gate: { refs: 1, approved: 1 }, titleJp: "あ" });
  const demoN4 = lesson({ id: "listen-n4-b", level: "N4", titleJp: "い", topic: "Хот" });
  const demoN5 = lesson({ id: "listen-n5-c", titleJp: "う", topic: "Гэр" });
  const lib = libraryOf([demoN4, verified, demoN5], { readyForTts: true, approved: 200, total: 200 });

  it("verified эхэнд, дараа нь түвшин/id-оор эрэмбэлнэ", () => {
    expect(visibleLessons(lib).map((l) => l.id)).toEqual(["listen-n5-a", "listen-n4-b", "listen-n5-c"]);
  });

  it("түвшин ба хайлтаар шүүнэ", () => {
    expect(visibleLessons(lib, { level: "N5" }).map((l) => l.id)).toEqual(["listen-n5-a", "listen-n5-c"]);
    expect(visibleLessons(lib, { q: "хот" }).map((l) => l.id)).toEqual(["listen-n4-b"]);
  });
});

describe("scoring", () => {
  it("хариултын тоо, хувь, тэнцсэн эсэхийг бодно", () => {
    const qs = lesson().questions;
    expect(scoreQuiz([0, 1], qs)).toMatchObject({ correct: 2, total: 2, pct: 1, passed: true });
    expect(scoreQuiz([0, null], qs)).toMatchObject({ correct: 1, pct: 0.5, passed: true });
    expect(scoreQuiz([2, null], qs)).toMatchObject({ correct: 0, pct: 0, passed: false });
    expect(scoreQuiz([], [])).toMatchObject({ correct: 0, total: 0, passed: false });
  });
});

describe("player state", () => {
  it("хурд нь зөвхөн 0.75 / 1 / 1.15 руу ойртоно", () => {
    expect(normalizeSpeed(0.8)).toBe(0.75);
    expect(normalizeSpeed("1.1")).toBe(1.15);
    expect(normalizeSpeed(null)).toBe(1);
    expect(nextSpeed(0.75)).toBe(1);
    expect(nextSpeed(1.15)).toBe(0.75);
    expect(LISTENING_SPEEDS).toEqual([0.75, 1, 1.15]);
  });

  it("горим бүр юу харуулахыг тодорхойлно", () => {
    expect(modeVisible("blind")).toEqual({ jp: false, furigana: false, mn: false });
    expect(modeVisible("script")).toEqual({ jp: true, furigana: true, mn: false });
    expect(modeVisible("translation")).toEqual({ jp: true, furigana: true, mn: true });
  });

  it("мөрийн индекс хязгаарт баригдаж, прогресс 0..1", () => {
    expect(clampLine(-3, 4)).toBe(0);
    expect(clampLine(9, 4)).toBe(3);
    expect(clampLine(1.4, 4)).toBe(1);
    expect(clampLine(0, 0)).toBe(0);
    expect(lineProgress(0, 4)).toBe(0.25);
    expect(lineProgress(3, 4)).toBe(1);
    expect(lineProgress(0, 0)).toBe(0);
  });
});
