import { describe, expect, it } from "vitest";
import { freshDoc, type Doc, type Mistake, type QuizRecord } from "./doc";
import { adaptiveFocus } from "./adaptive";

const quiz = (kind: string, correct: number, total: number): QuizRecord =>
  ({ at: 1, kind, level: "N5", correct, total, minutes: 1 });

const mistake = (id: string, section: Mistake["section"], level: Mistake["level"] = "N5"): Mistake => ({
  id, kind: section === "grammar" ? "grammar-mn" : section === "reading" ? "reading" : "vocab-jp-mn",
  level, prompt: id, answer: "a", given: "b", at: 1, count: 1, section,
});

const docWith = (quizzes: QuizRecord[], mistakes: Mistake[] = []): Doc =>
  ({ ...freshDoc(), quizzes, mistakes });

describe("adaptive daily focus", () => {
  it("targets the weakest pillar with its own mistake drills", () => {
    const doc = docWith(
      [quiz("vocab-jp-mn", 9, 10), quiz("reading", 4, 10), quiz("vocab-listen", 8, 10)],
      [mistake("r1", "reading"), mistake("r2", "reading"), mistake("r3", "reading"), mistake("r4", "reading")],
    );
    const f = adaptiveFocus(doc, "N5", 30);
    expect(f).not.toBeNull();
    expect(f!.pillar).toBe("reading");
    /* 4/10 = 40% − 4 идэвхтэй алдааны 8% penalty = 37% */
    expect(f!.pct).toBe(37);
    expect(f!.drillCount).toBeGreaterThanOrEqual(3);
    expect(f!.drillCount).toBeLessThanOrEqual(4);
    expect(f!.to).toBe("mistakes?section=reading");
    expect(f!.minutes).toBeLessThanOrEqual(30 / 3);
  });

  it("never exceeds the pace preset — 15 / 30 / 60 minutes", () => {
    const doc = docWith([quiz("grammar-mn", 2, 10)], [mistake("g1", "grammar")]);
    for (const minutes of [15, 30, 60]) {
      const f = adaptiveFocus(doc, "N5", minutes);
      expect(f).not.toBeNull();
      expect(f!.minutes).toBeLessThanOrEqual(Math.floor(minutes / 3));
      expect(f!.minutes).toBeGreaterThanOrEqual(3);
    }
  });

  it("sends a weak pillar with no mistakes to practice instead of a fake drill", () => {
    const doc = docWith([quiz("vocab-jp-mn", 3, 10)]);
    const f = adaptiveFocus(doc, "N5", 30);
    expect(f!.drillCount).toBe(0);
    expect(f!.to).toBe("quiz?level=N5");
  });

  it("returns null when nothing is genuinely weak", () => {
    const doc = docWith([quiz("vocab-jp-mn", 9, 10), quiz("reading", 9, 10), quiz("vocab-listen", 9, 10)]);
    expect(adaptiveFocus(doc, "N5", 30)).toBeNull();
  });

  it("returns null without evidence rather than inventing a weakness", () => {
    expect(adaptiveFocus(freshDoc(), "N5", 30)).toBeNull();
    expect(adaptiveFocus(docWith([quiz("vocab-jp-mn", 2, 10)]), "N5", 0)).toBeNull();
  });
});
