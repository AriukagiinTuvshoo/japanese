import { describe, expect, it } from "vitest";
import {
  JLPT_PASS_TOTAL, SPRINTS, assessJlpt, assessSprint, buildSprint, buildStarQuestions,
  chunkJapanese, clock, decodeStarOrder, encodeStarOrder, isStarOrder, jlptScale,
  normalizeExamHistory, normalizeExamReview, pacingReport, sectionMark, starIsCorrect,
  starOrderText, verdictFor,
} from "./jlpt";
import { EXAM_BLUEPRINTS } from "./study";
import type { Grammar } from "./types";
import type { Level } from "./types";

const allOrders: number[][] = [];
for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) {
  const o = [a, b, c, d];
  if (new Set(o).size === 4) allOrders.push(o);
}

describe("★ star ordering", () => {
  it("encodes every permutation uniquely to 0..23 and decodes back", () => {
    expect(allOrders).toHaveLength(24);
    const codes = new Set(allOrders.map(encodeStarOrder));
    expect(codes.size).toBe(24);
    for (const order of allOrders) {
      const code = encodeStarOrder(order);
      expect(code).toBeGreaterThanOrEqual(0);
      expect(code).toBeLessThan(24);
      expect(decodeStarOrder(code)).toEqual(order);
    }
  });

  it("rejects out-of-range codes and non-permutations", () => {
    expect(decodeStarOrder(-1)).toEqual([]);
    expect(decodeStarOrder(24)).toEqual([]);
    expect(decodeStarOrder(1.5)).toEqual([]);
    expect(isStarOrder([0, 1, 2, 3])).toBe(true);
    expect(isStarOrder([0, 1, 1, 3])).toBe(false);
    expect(isStarOrder([0, 1, 2])).toBe(false);
  });

  it("grades only the exact order", () => {
    const correct = [2, 0, 3, 1];
    expect(starIsCorrect(correct, encodeStarOrder(correct))).toBe(true);
    expect(starIsCorrect(correct, encodeStarOrder([0, 2, 3, 1]))).toBe(false);
    expect(starIsCorrect(correct, null)).toBe(false);
    expect(starOrderText(["A", "B", "C", "D"], encodeStarOrder([2, 0, 3, 1]))).toBe("CADB");
  });
});

describe("chunkJapanese", () => {
  const sentences = [
    "私は学生です。",
    "今日は天気がいいです。",
    "新製品の発売に際して、記者会見が開かれた。",
    "散歩がてら、駅前の本屋に寄って新刊をのぞいてきた。",
    "私は弟に古いゲームをあげた。",
  ];

  it("splits Japanese sentences into four non-empty pieces that rejoin exactly", () => {
    for (const s of sentences) {
      const chunks = chunkJapanese(s);
      expect(chunks, s).not.toBeNull();
      expect(chunks!.length).toBe(4);
      expect(chunks!.join("")).toBe(s.replace(/\s+/g, ""));
      expect(chunks!.every((c) => c.length >= 1)).toBe(true);
    }
  });

  it("refuses sentences that are too short or too long", () => {
    expect(chunkJapanese("です。")).toBeNull();
    expect(chunkJapanese("あ".repeat(120))).toBeNull();
  });
});

const grammarFixture: Grammar[] = [
  {
    id: "wa", p: "〜は", lvl: "N5", en: "topic marker", mn: "сэдвийг заана",
    form: "Noun + は", note: null,
    ex: [{ ja: "私は学生です。", fg: "{私|わたし}は{学生|がくせい}です。", en: "I am a student.", mn: "Би оюутан." }],
  },
  {
    id: "ga", p: "〜が", lvl: "N5", en: "subject marker", mn: "эзнийг заана",
    form: "Noun + が", note: null,
    ex: [{ ja: "今日は天気がいいです。", fg: "", en: "The weather is nice today.", mn: "Өнөөдөр цагаар сайхан." }],
  },
] as Grammar[];

describe("buildStarQuestions", () => {
  it("builds gradable four-slot questions from real examples", () => {
    const qs = buildStarQuestions(grammarFixture, "N5", 3, "mn");
    expect(qs.length).toBe(2);
    for (const q of qs) {
      expect(q.kind).toBe("star");
      expect(q.options).toHaveLength(4);
      expect(q.star).toBeDefined();
      const order = q.star!.answer;
      expect(isStarOrder(order)).toBe(true);
      expect(q.answer).toBe(encodeStarOrder(order));
      /* Зөв эрэмбээр залгахад эх өгүүлбэр гарна. */
      expect(order.map((i) => q.options[i]).join("")).toContain("。");
      expect(order.map((i) => q.options[i]).join("").length).toBeGreaterThan(6);
    }
  });
});

describe("JLPT sectional cutoffs", () => {
  it("uses official 180-point totals and pass marks", () => {
    expect(JLPT_PASS_TOTAL).toEqual({ N5: 80, N4: 90, N3: 95, N2: 90, N1: 100 });
    for (const level of Object.keys(EXAM_BLUEPRINTS) as Level[]) {
      const scale = jlptScale(EXAM_BLUEPRINTS[level]);
      expect(scale.totalMax).toBe(180);
    }
    expect(jlptScale(EXAM_BLUEPRINTS.N5).marks).toEqual([38, 19]);
    expect(jlptScale(EXAM_BLUEPRINTS.N4).marks).toEqual([38, 19]);
    expect(jlptScale(EXAM_BLUEPRINTS.N3).marks).toEqual([19, 19, 19]);
    expect(jlptScale(EXAM_BLUEPRINTS.N2).marks).toEqual([19, 19, 19]);
    expect(jlptScale(EXAM_BLUEPRINTS.N1).marks).toEqual([19, 19, 19]);
    expect(sectionMark(120)).toBe(38);
    expect(sectionMark(60)).toBe(19);
  });

  it("passes when total and every section clear the cutoff", () => {
    const a = assessJlpt("N2", [
      { name: "Хэлний мэдлэг", correct: 14, total: 20, score: 42, max: 60 },
      { name: "Уншлага", correct: 9, total: 12, score: 45, max: 60 },
      { name: "Сонсгол", correct: 8, total: 12, score: 40, max: 60 },
    ]);
    expect(a.total).toBe(127);
    expect(a.max).toBe(180);
    expect(a.passTotal).toBe(90);
    expect(a.passed).toBe(true);
    expect(a.verdict).toBe("pass");
    expect(a.totalPassedSectionFailed).toBe(false);
  });

  it("fails a total pass when one section is under its cutoff (足切り)", () => {
    const a = assessJlpt("N2", [
      { name: "Хэлний мэдлэг", correct: 20, total: 20, score: 60, max: 60 },
      { name: "Уншлага", correct: 4, total: 12, score: 18, max: 60 },
      { name: "Сонсгол", correct: 10, total: 12, score: 50, max: 60 },
    ]);
    expect(a.total).toBe(128);
    expect(a.total).toBeGreaterThan(a.passTotal);
    expect(a.passed).toBe(false);
    expect(a.failed.map((f) => f.name)).toEqual(["Уншлага"]);
    expect(a.failed[0].failBy).toBe(1);
    expect(a.totalPassedSectionFailed).toBe(true);
    expect(a.verdict).toBe("borderline");
  });

  it("marks a big sectional gap as at-risk even with a passing total", () => {
    const a = assessJlpt("N1", [
      { name: "Хэлний мэдлэг", correct: 18, total: 22, score: 49, max: 60 },
      { name: "Уншлага", correct: 12, total: 14, score: 51, max: 60 },
      { name: "Сонсгол", correct: 2, total: 12, score: 10, max: 60 },
    ]);
    expect(a.passed).toBe(false);
    expect(a.verdict).toBe("at-risk");
    expect(a.failed[0].failBy).toBe(9);
  });

  it("uses the two-section N5 cutoffs (38/120 and 19/60)", () => {
    const a = assessJlpt("N5", [
      { name: "Хэлний мэдлэг · Уншлага", correct: 15, total: 20, score: 90, max: 120 },
      { name: "Сонсгол", correct: 3, total: 10, score: 18, max: 60 },
    ]);
    expect(a.total).toBe(108);
    expect(a.passed).toBe(false);
    expect(a.failed[0].mark).toBe(19);
    expect(a.failed[0].failBy).toBe(1);
    expect(a.totalPassedSectionFailed).toBe(true);
  });

  it("treats a near total miss as borderline and a far one as at-risk", () => {
    expect(verdictFor(88, 90, [])).toBe("borderline");
    expect(verdictFor(70, 90, [])).toBe("at-risk");
    expect(verdictFor(95, 90, [{ name: "x", correct: 1, total: 1, score: 10, max: 60, mark: 19, below: true, failBy: 9 }])).toBe("at-risk");
  });

  it("assesses a section sprint against its own cutoff", () => {
    const good = assessSprint("N2", { name: "Дүрэм", correct: 7, total: 8, score: 53, max: 60 });
    expect(good.scale).toBe("section");
    expect(good.passTotal).toBe(19);
    expect(good.verdict).toBe("pass");
    const weak = assessSprint("N2", { name: "Дүрэм", correct: 1, total: 8, score: 8, max: 60 });
    expect(weak.passed).toBe(false);
    expect(weak.verdict).toBe("at-risk");
  });
});

describe("pacing telemetry", () => {
  it("computes target pace, delta and slow questions", () => {
    const p = pacingReport(10, 5, [60_000, 60_000, 90_000, 240_000, 60_000]);
    expect(p.targetMs).toBe(120_000);
    expect(p.budgetMs).toBe(600_000);
    expect(p.spentMs).toBe(510_000);
    expect(p.deltaMs).toBe(-90_000);
    expect(p.onPace).toBe(true);
    expect(p.slow).toEqual([3]);
    expect(p.slowest).toBe(3);
  });

  it("flags an over-budget section", () => {
    const p = pacingReport(5, 4, [100_000, 100_000, 100_000, 100_000]);
    expect(p.targetMs).toBe(75_000);
    expect(p.deltaMs).toBe(100_000);
    expect(p.onPace).toBe(false);
    expect(clock(p.deltaMs)).toBe("1:40");
    expect(clock(0)).toBe("0:00");
  });
});

describe("sprint definitions", () => {
  it("keeps every sprint within the 5–15 minute brief", () => {
    expect(SPRINTS.map((s) => s.id)).toEqual(["kanji", "usage", "star", "reading", "listening"]);
    for (const s of SPRINTS) {
      expect(s.minutes).toBeGreaterThanOrEqual(5);
      expect(s.minutes).toBeLessThanOrEqual(15);
      expect(s.max).toBe(60);
    }
  });

  it("builds a star sprint with at least one ★ question", () => {
    const built = buildSprint(SPRINTS[2], "N5", {
      vocab: [], kanji: [], grammar: grammarFixture, reading: [],
    }, "mn");
    expect(built.questions.some((q) => q.kind === "star")).toBe(true);
    expect(built.section.id).toBe("sprint-star");
    expect(built.section.minutes).toBe(8);
  });
});

describe("exam history normalization", () => {
  it("keeps legacy records and drops invalid ones", () => {
    const legacy = {
      id: "ex-1", level: "N2", at: 1000,
      sections: [{ name: "Уншлага", correct: 5, total: 10, score: 30, max: 60 }],
      total: 88, max: 180, passed: false, minutes: 40, mock: true,
    };
    const list = normalizeExamHistory([
      legacy,
      { id: "bad", level: "XX" },
      null,
      { id: "ex-2", level: "N5", at: 2, sections: [], total: 0, max: 180, passed: false, minutes: 5, mock: true,
        mode: "sprint", sprint: "star", verdict: "borderline",
        review: [{ sid: "sprint-star", prompt: "★", given: "A", correct: "B", flagged: true, spentMs: 42_000, ok: false }] },
    ]);
    expect(list).toHaveLength(2);
    expect(list[0].mode).toBeUndefined();
    expect(list[0].review).toBeUndefined();
    expect(list[1].mode).toBe("sprint");
    expect(list[1].verdict).toBe("borderline");
    expect(list[1].review?.[0].flagged).toBe(true);
    expect(list[1].review?.[0].spentMs).toBe(42_000);
  });

  it("sanitizes review fields and caps the list", () => {
    const review = Array.from({ length: 120 }, (_, i) => ({
      sid: "s", prompt: `q${i}`.repeat(400), given: "g", correct: "c",
      flagged: "yes", spentMs: -50, ok: 1,
    }));
    const clean = normalizeExamReview(review)!;
    expect(clean).toHaveLength(80);
    expect(clean[0].prompt.length).toBeLessThanOrEqual(300);
    expect(clean[0].flagged).toBe(false);
    expect(clean[0].spentMs).toBe(0);
    expect(clean[0].ok).toBe(false);
    expect(normalizeExamReview("nope")).toBeUndefined();
  });

  it("caps stored history at 60 attempts", () => {
    const list = normalizeExamHistory(Array.from({ length: 90 }, (_, i) => ({
      id: `ex-${i}`, level: "N3", at: i, sections: [], total: 0, max: 180, passed: false, minutes: 1, mock: true,
    })));
    expect(list).toHaveLength(60);
  });
});
