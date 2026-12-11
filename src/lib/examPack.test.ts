import { describe, expect, it } from "vitest";
import bank from "../data/exams/n2/questions.json";
import manifest from "../data/exams/n2/manifest.json";
import {
  MONDAI_WEIGHT, analysisAllowed, estimateBand, optionNumberMismatch, scoreWeighted,
  sectionCutoff, toExamQuestion, totalCutoff, validatePackBank, validatePackQuestion,
  type PackQuestion,
} from "./examPack";

const base = (over: Partial<PackQuestion> = {}): PackQuestion => ({
  id: "n2q-test",
  jlptLevel: "N2",
  section: "lang",
  sectionLabel: "文字・語彙",
  mondai: 1,
  mondaiLabel: "問題1 【漢字読み】",
  weight: 1.0,
  prompt: "次の言葉の読み方として最もよいものを選びなさい。",
  question: "事実を誇張して話す。",
  options: ["ほちょう", "ごちょう", "こちょう", "かちょう"],
  correct: 3,
  explanation: { core: "「誇張」は「こちょう」と読む。", vocab: [], kanji: [] },
  source: "original-n2-pack",
  reviewStatus: "pending_mn_review",
  ...over,
});

/** 60-аас `ok` зөвийг өгсөн нэгж жинтэй жагсаалт. */
const units = (n: number, ok: number, bucket: "lang" | "reading" | "listening" = "lang") =>
  Array.from({ length: n }, (_, i) => ({ weight: 1, bucket, correct: i < ok }));

describe("жинтэй JLPT оноо", () => {
  it("хэсгийн оноог 0–60 болгож дугуйлна", () => {
    const r = scoreWeighted("N2", [...units(60, 30, "lang"), ...units(60, 60, "reading")]);
    const lang = r.sections.find((s) => s.key === "lang")!;
    const reading = r.sections.find((s) => s.key === "reading")!;
    expect(lang.score).toBe(30);
    expect(reading.score).toBe(60);
    expect(r.total).toBe(90);
  });

  it("≥19/60 хэсгийн босгыг яг 19 дээр хангана", () => {
    const r = scoreWeighted("N2", [...units(60, 19, "lang"), ...units(60, 19, "reading")]);
    expect(r.sections.filter((s) => s.weightedTotal > 0).map((s) => s.score)).toEqual([19, 19]);
    expect(r.sections.filter((s) => s.weightedTotal > 0).every((s) => s.passed)).toBe(true);
    /* Нийт 38 — нийт босго 90-д хүрэхгүй тул дүн нь тэнцэхгүй. */
    expect(r.passed).toBe(false);
  });

  it("18/60 нь хэсгийн босгоос унана", () => {
    const r = scoreWeighted("N2", [...units(60, 18, "lang"), ...units(60, 60, "reading")]);
    expect(r.passed).toBe(false);
    expect(r.failedSections).toEqual(["lang"]);
  });

  it("нийт оноо хүрсэн ч хэсэг унасан бол тэнцэхгүй", () => {
    const r = scoreWeighted("N2", [...units(60, 18, "lang"), ...units(60, 60, "reading"), ...units(60, 60, "listening")]);
    expect(r.total).toBeGreaterThanOrEqual(totalCutoff("N2"));
    expect(r.passed).toBe(false);
    expect(r.failedSections).toEqual(["lang"]);
  });

  it("N5/N4-ийн хэсгийн босго 38/120, нийт босго түвшин бүрд албан ёсны", () => {
    expect(sectionCutoff("N5")).toBe(38);
    expect(sectionCutoff("N1")).toBe(19);
    expect([totalCutoff("N1"), totalCutoff("N2"), totalCutoff("N3"), totalCutoff("N4"), totalCutoff("N5")])
      .toEqual([100, 90, 95, 90, 80]);
  });

  it("±4 IRT интервал 0-ээс доош гарахгүй", () => {
    expect(estimateBand(19)).toEqual({ low: 15, high: 23 });
    expect(estimateBand(2)).toEqual({ low: 0, high: 6 });
  });

  it("Mondai жин нь прототипийн томьёотой таарна", () => {
    expect(MONDAI_WEIGHT[1]).toBe(1.0);
    expect(MONDAI_WEIGHT[8]).toBe(1.5);
    expect(MONDAI_WEIGHT[10]).toBe(2.0);
    expect(MONDAI_WEIGHT[11]).toBe(2.8);
    expect(MONDAI_WEIGHT[13]).toBe(4.0);
  });
});

describe("багцын схем ба дүрэм", () => {
  it("цэвэр асуулт алдаагүй", () => {
    expect(validatePackQuestion(base())).toEqual([]);
  });

  it("давхардсан сонголтыг барьна", () => {
    const issues = validatePackQuestion(base({ options: ["ところで", "ところで", "それで", "しかし"] }));
    expect(issues.join(" ")).toContain("давхардсан сонголт");
  });

  it("буруу жин ба correct-ийг барьна", () => {
    expect(validatePackQuestion(base({ weight: 3 })).join(" ")).toContain("жин");
    expect(validatePackQuestion(base({ correct: 5 })).join(" ")).toContain("correct");
  });

  it("raw HTML үлдсэнийг барьна", () => {
    expect(validatePackQuestion(base({ question: "事実を<u>誇張</u>して話す。" })).join(" ")).toContain("raw HTML");
  });

  it("тайлбарын «N番» зөрчлийг барьна", () => {
    expect(optionNumberMismatch("正解は1番です。", 2)).toEqual([1]);
    const issues = validatePackQuestion(base({ correct: 2, explanation: { core: "正解は1番です。", vocab: [], kanji: [] } }));
    expect(issues.join(" ")).toContain("«N番»");
  });

  it("lock дүрэм: шалгалтад илгээх хүртэл хаалттай", () => {
    expect(analysisAllowed("exam", false)).toBe(false);
    expect(analysisAllowed("exam", true)).toBe(true);
    expect(analysisAllowed("practice", false)).toBe(true);
  });
});

describe("бодит N2 банк", () => {
  it("527 цэвэр асуулт, схем алдаагүй", () => {
    expect(validatePackBank(bank)).toEqual([]);
    expect(bank.length).toBe(527);
  });

  it("багцууд 75 / 23 / 52 асуулттай, id бүгд банкид байна", () => {
    const ids = new Set(bank.map((q) => q.id));
    const byId = new Map(manifest.packs.map((p) => [p.id, p]));
    expect(byId.get("final-2026-12")!.questionIds.length).toBe(75);
    expect(byId.get("dokkai-23")!.questionIds.length).toBe(23);
    expect(byId.get("lang-52")!.questionIds.length).toBe(52);
    for (const p of manifest.packs) for (const id of p.questionIds) expect(ids.has(id)).toBe(true);
  });

  it("7 хоног бүгд банкид байгаа id-аар л заана", () => {
    const ids = new Set(bank.map((q) => q.id));
    expect(manifest.bootcamp.length).toBe(7);
    for (const d of manifest.bootcamp) {
      expect(d.questionIds.length).toBeGreaterThan(0);
      for (const id of d.questionIds) expect(ids.has(id)).toBe(true);
    }
  });

  it("id давхардалгүй, тайлбар бүр гол шалтгаантай", () => {
    expect(new Set(bank.map((q) => q.id)).size).toBe(bank.length);
    expect(bank.every((q) => q.explanation.core.length > 0)).toBe(true);
  });

  it("QuizRunner асуулт руу зөв хөрвөнө", () => {
    const q = toExamQuestion(bank[0] as PackQuestion);
    expect(q.level).toBe("N2");
    expect(q.answer).toBe(bank[0].correct - 1);
    expect(q.analysis?.weight).toBe(bank[0].weight);
    expect(q.options.length).toBe(4);
  });

  it("алдааны дэвтэрийн түлхүүр нь асуултын өөрийн id", () => {
    const q = toExamQuestion(bank[0] as PackQuestion);
    expect(q.mistakeId).toBe(bank[0].id);
    expect(q.kind).toContain(bank[0].section === "reading" ? "n2-reading" : "n2-lang");
  });
});
