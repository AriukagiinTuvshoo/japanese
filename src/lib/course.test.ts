import { describe, expect, it } from "vitest";
import {
  COURSE_DEFAULT_DAYS,
  buildCourse,
  clampCourseDays,
  courseDate,
  courseDayCounts,
  isoLocalDate,
  splitEven,
} from "./course";
import type { Grammar, Kanji, Vocab } from "./types";

const kanji = (k: string) => ({ k } as Kanji);
const vocab = (id: string) => ({ id, w: id } as Vocab);
const grammar = (id: string) => ({ id, p: id } as Grammar);

const K = ["日", "月", "火", "水", "木", "金", "土"].map(kanji);
const V = Array.from({ length: 10 }, (_, i) => vocab(`v${i}`));
const G = Array.from({ length: 3 }, (_, i) => grammar(`g${i}`));

describe("course: хуваарилалт", () => {
  it("splitEven нийлбэр, дараалал, тэнцвэрийг хадгална", () => {
    const parts = splitEven([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3);
    expect(parts.flat()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(parts.map((p) => p.length)).toEqual([4, 3, 3]);
    expect(splitEven([], 4).map((p) => p.length)).toEqual([0, 0, 0, 0]);
  });

  it("clampCourseDays 7–365 хязгаарт оруулна", () => {
    expect(clampCourseDays(0)).toBe(7);
    expect(clampCourseDays(Number.NaN)).toBe(COURSE_DEFAULT_DAYS);
    expect(clampCourseDays(1000)).toBe(365);
  });

  it("buildCourse бүх контентыг давхардалгүй хуваарилна", () => {
    const days = 4;
    const course = buildCourse({ days, startedAt: Date.UTC(2026, 0, 1, 12), kanji: K, vocab: V, grammar: G });
    expect(course).toHaveLength(days);

    const kanjiAll = course.flatMap((d) => d.kanji.map((k) => k.k));
    const vocabAll = course.flatMap((d) => d.vocab.map((v) => v.id));
    const grammarAll = course.flatMap((d) => d.grammar.map((g) => g.id));
    expect(kanjiAll.sort()).toEqual(K.map((k) => k.k).sort());
    expect(new Set(vocabAll).size).toBe(V.length);
    expect(new Set(grammarAll).size).toBe(G.length);

    // Өдрийн тоо тэнцвэртэй (4 хоногт 7 ханз → 2,2,2,1)
    expect(course.map((d) => d.kanji.length)).toEqual([2, 2, 2, 1]);
  });

  it("давтлага нь өмнөх өдрөөс авч, өдөр дотор давхардахгүй", () => {
    const course = buildCourse({ days: 4, startedAt: Date.now(), kanji: K, vocab: V, grammar: G });
    expect(course[0].reviewVocab).toHaveLength(0);
    expect(course[0].reviewKanji).toHaveLength(0);
    expect(course[1].reviewVocab.length).toBeGreaterThan(0);
    const ids = new Set(course[1].vocab.map((v) => v.id));
    for (const r of course[1].reviewVocab) expect(ids.has(r.id)).toBe(false);
    // давтлагын дээд хэмжээ
    for (const d of course) expect(d.reviewVocab.length).toBeLessThanOrEqual(8);
  });

  it("огноо нь эхэлсэн өдрөөс нэг хоногоор урагшилна", () => {
    const start = new Date(2026, 11, 1, 12).getTime();
    expect(courseDate(start, 1)).toBe("2026-12-01");
    expect(courseDate(start, 3)).toBe("2026-12-03");
    expect(isoLocalDate(start)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("courseDayCounts давтлагыг тусад нь тоолно", () => {
    const [d] = buildCourse({ days: 7, startedAt: Date.now(), kanji: K, vocab: V, grammar: G });
    const c = courseDayCounts(d);
    expect(c).toEqual({ kanji: 1, vocab: 2, grammar: 1, review: 0 });
  });
});
