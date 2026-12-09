import { describe, expect, it } from "vitest";
import { freshDoc, type Doc, type ExamRecord, type QuizRecord } from "./doc";
import { readiness } from "./readiness";

const quiz = (kind: string, correct: number, total: number, level: "N5" | "N2" = "N5"): QuizRecord =>
  ({ at: 1, kind, level, correct, total, minutes: 1 });

const exam = (over: Partial<ExamRecord> = {}): ExamRecord => ({
  id: "e1", level: "N5", at: 1, total: 80, max: 180, passed: false, minutes: 30, mock: true,
  sections: [
    { name: "Хэлний мэдлэг · Уншлага", correct: 12, total: 20, score: 72, max: 120 },
    { name: "Сонсгол", correct: 5, total: 10, score: 30, max: 60 },
  ],
  ...over,
});

const docWith = (quizzes: QuizRecord[], exams: ExamRecord[] = [], mistakes: Doc["mistakes"] = []): Doc =>
  ({ ...freshDoc(), quizzes, exams, mistakes });

describe("JLPT readiness score", () => {
  it("uses the three official pillars with their weights", () => {
    const r = readiness(docWith([
      quiz("vocab-jp-mn", 5, 10),
      quiz("reading", 9, 10),
      quiz("vocab-listen", 7, 10),
    ]), "N5");
    expect(r.hasData).toBe(true);
    expect(r.pillars.map((p) => p.score)).toEqual([50, 90, 70]);
    expect(r.pillars.map((p) => p.weight)).toEqual([0.4, 0.3, 0.3]);
    /* 50*0.4 + 90*0.3 + 70*0.3 = 68 */
    expect(r.score).toBe(68);
  });

  it("renormalises weights when a pillar has no data", () => {
    const r = readiness(docWith([quiz("vocab-jp-mn", 5, 10), quiz("reading", 9, 10)]), "N5");
    expect(r.pillars.find((p) => p.id === "listening")?.hasData).toBe(false);
    expect(r.score).toBe(67);
    expect(r.pillars.reduce((a, p) => a + p.weight, 0)).toBeCloseTo(1, 5);
  });

  it("merges exam sections into the pillars and applies a mistake penalty", () => {
    const base = readiness(docWith([quiz("vocab-jp-mn", 10, 10)], [exam()]), "N5");
    const lang = base.pillars.find((p) => p.id === "language")!;
    /* quiz 10/10 + exam 12/20 = 22/30 = 73% */
    expect(lang.correct).toBe(22);
    expect(lang.total).toBe(30);
    expect(lang.score).toBe(73);

    const withMistakes = readiness(docWith([quiz("vocab-jp-mn", 10, 10)], [exam()], [
      { id: "m1", kind: "vocab-jp-mn", level: "N5", prompt: "x", answer: "a", given: "b", at: 1, count: 1, section: "vocab" },
      { id: "m2", kind: "grammar-mn", level: "N5", prompt: "y", answer: "a", given: "b", at: 1, count: 1, section: "grammar" },
    ]), "N5");
    /* 5 идэвхтэй алдаа биш, 2 → 4% penalty: 73 * 0.96 = 70.08 → 70 */
    expect(withMistakes.pillars.find((p) => p.id === "language")!.score).toBe(70);
  });

  it("is scoped to the selected level and reports no data honestly", () => {
    const doc = docWith([quiz("vocab-jp-mn", 9, 10, "N2")]);
    expect(readiness(doc, "N5").hasData).toBe(false);
    expect(readiness(doc, "N5").score).toBe(0);
    expect(readiness(doc, "N2").score).toBeGreaterThan(0);
  });

  it("builds the exam trend oldest → newest and exposes the weakest three", () => {
    const r = readiness(docWith(
      [quiz("vocab-jp-mn", 6, 10), quiz("reading", 4, 10), quiz("vocab-listen", 8, 10)],
      [exam({ id: "old", at: 1, total: 60 }), exam({ id: "new", at: 5, total: 120 })],
    ), "N5");
    expect(r.trend.map((p) => p.pct)).toEqual([33, 67]);
    expect(r.weakSpots.map((w) => w.id).sort()).toEqual(["language", "listening", "reading"]);
    expect(r.weakSpots[0].to).toContain("reading?level=N5");
  });

  it("sorts weak spots lowest score first with drill routes", () => {
    const r = readiness(docWith([
      quiz("vocab-jp-mn", 9, 10), quiz("reading", 2, 10), quiz("vocab-listen", 6, 10),
    ]), "N5");
    expect(r.weakSpots[0]).toMatchObject({ id: "reading", score: 20, to: "reading?level=N5" });
    expect(r.weakSpots[1].to).toContain("listening?level=N5");
  });
});
