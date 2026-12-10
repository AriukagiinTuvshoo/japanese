import { describe, expect, it } from "vitest";
import { freshDoc, type Doc, type Mistake } from "./doc";
import { addMistakes, resolveMistake, setMistakeReason } from "./deletions";
import {
  activeMistakes, buildRetestQuestions, isMistakeActive, mistakePasses, retestQuestion,
  srsKeyOfMistake, srsKeysToAdd, sectionOfKind, PASS_TARGET,
} from "./mistakes";
import { leechCards, newCard, type Card } from "./srs";

const entry = (over: Partial<Mistake> = {}): Omit<Mistake, "at" | "count"> => ({
  id: "v-jm-1",
  kind: "vocab-jp-mn",
  level: "N5",
  prompt: "学生",
  answer: "оюутан",
  given: "багш",
  section: "vocab",
  source: "exam",
  options: ["оюутан", "багш", "сургууль", "ном"],
  answerIndex: 0,
  explain: "学生 = оюутан.",
  ...over,
});

const docWith = (mistakes: Mistake[]): Doc => ({ ...freshDoc(), mistakes });

describe("automatic mistake capture", () => {
  it("deduplicates the same item and keeps a miss count", () => {
    let doc = freshDoc();
    doc = addMistakes(doc, [entry()], 1_000);
    doc = addMistakes(doc, [entry()], 2_000);
    expect(doc.mistakes).toHaveLength(1);
    expect(doc.mistakes[0].count).toBe(2);
    expect(doc.mistakes[0].last).toBe(2_000);
    expect(doc.mistakes[0].options).toEqual(["оюутан", "багш", "сургууль", "ном"]);
    expect(doc.mistakes[0].answerIndex).toBe(0);
  });

  it("keeps distinct items apart and tags the section", () => {
    const doc = addMistakes(freshDoc(), [
      entry(),
      entry({ id: "g-1", kind: "grammar-use", section: "grammar" }),
      entry({ id: "r-read-1-0", kind: "reading", section: "reading" }),
    ], 1_000);
    expect(doc.mistakes.map((m) => m.section).sort()).toEqual(["grammar", "reading", "vocab"]);
    expect(sectionOfKind("vocab-listen")).toBe("listening");
    expect(sectionOfKind("kanji-read")).toBe("kanji");
  });

  it("stores a 1-tap reason and clears it on toggle-off", () => {
    let doc = addMistakes(freshDoc(), [entry()], 1_000);
    doc = setMistakeReason(doc, "v-jm-1", "vocab");
    expect(doc.mistakes[0].reason).toBe("vocab");
    doc = setMistakeReason(doc, "v-jm-1", undefined);
    expect(doc.mistakes[0].reason).toBeUndefined();
  });
});

describe("two-pass graduation", () => {
  it("stays active after the first correct re-test and graduates after the second", () => {
    let doc = addMistakes(freshDoc(), [entry()], 1_000);
    doc = resolveMistake(doc, "v-jm-1", 2_000);
    expect(doc.mistakes).toHaveLength(1);
    expect(mistakePasses(doc.mistakes[0])).toBe(1);
    expect(isMistakeActive(doc.mistakes[0])).toBe(true);

    doc = resolveMistake(doc, "v-jm-1", 3_000);
    expect(doc.mistakes).toHaveLength(0);
    expect(doc.deleted?.["m:v-jm-1"]).toBe(3_000);
  });

  it("resets to zero when the item is missed again", () => {
    let doc = addMistakes(freshDoc(), [entry()], 1_000);
    doc = resolveMistake(doc, "v-jm-1", 2_000);
    doc = addMistakes(doc, [entry()], 3_000);
    expect(doc.mistakes[0].passes).toBe(0);
    expect(PASS_TARGET).toBe(2);
  });

  it("builds a re-test question from the stored snapshot only", () => {
    const doc = addMistakes(freshDoc(), [entry()], 1_000);
    const qs = buildRetestQuestions(doc.mistakes);
    expect(qs).toHaveLength(1);
    expect(qs[0].id).toBe("v-jm-1");
    expect(qs[0].refId).toBe("v-jm-1");
    expect(qs[0].options).toEqual(["оюутан", "багш", "сургууль", "ном"]);
    expect(qs[0].answer).toBe(0);

    /* Хуучин snapshot-гүй бичлэг re-test-д орохгүй — таамаглахгүй. */
    const legacy = docWith([{ ...entry(), at: 1, count: 1, options: undefined, answerIndex: undefined } as Mistake]);
    expect(retestQuestion(legacy.mistakes[0])).toBeNull();
    expect(buildRetestQuestions(legacy.mistakes)).toHaveLength(0);
  });
});

describe("SRS push from the mistake bank", () => {
  it("maps vocab, kanji and grammar to collision-free keys", () => {
    expect(srsKeyOfMistake({ id: "v-jm-1", kind: "vocab-jp-mn", section: "vocab" })).toBe("v-jm-1");
    expect(srsKeyOfMistake({ id: "学", kind: "kanji-mn", section: "kanji" })).toBe("学");
    expect(srsKeyOfMistake({ id: "wa", kind: "grammar-use", section: "grammar" })).toBe("g:wa");
    expect(srsKeyOfMistake({ id: "r-read-1-0", kind: "reading", section: "reading" })).toBeNull();
  });

  it("adds without duplicates and skips what is already in SRS", () => {
    const doc = addMistakes(freshDoc(), [
      entry(),
      entry({ id: "g-1", kind: "grammar-mn", section: "grammar" }),
      entry({ id: "r-1", kind: "reading", section: "reading" }),
    ], 1_000);
    const first = srsKeysToAdd(doc.mistakes, {});
    expect(first.added.map((x) => x.key)).toEqual(["v-jm-1", "g:g-1"]);
    expect(first.skipped).toBe(1);

    const second = srsKeysToAdd(doc.mistakes, { "v-jm-1": newCard() });
    expect(second.added.map((x) => x.key)).toEqual(["g:g-1"]);
    expect(second.skipped).toBe(2);
  });

  it("N2 багцын асуултыг өөрийн id-аар, уншлагыг нь уншлага болгож бүртгэнэ", () => {
    expect(sectionOfKind("n2-reading-m13")).toBe("reading");
    expect(sectionOfKind("n2-lang-m5")).toBe("vocab");
    /* Багц асуулт нь SRS карт биш — толь/ханзны бичлэг рүү заадаггүй. */
    expect(srsKeyOfMistake({ id: "N2_D4_Q49", kind: "n2-lang-m5", section: "vocab" })).toBeNull();
    /* Нэг банкны хоёр асуулт нэг бичлэгт нийлэхгүй. */
    const doc = addMistakes(freshDoc(), [
      entry({ id: "N2_A", kind: "n2-lang-m5", level: "N2" }),
      entry({ id: "N2_B", kind: "n2-lang-m5", level: "N2" }),
    ], 1_000);
    expect(doc.mistakes.map((m) => m.id).sort()).toEqual(["N2_A", "N2_B"]);
  });

  it("filters the active queue by level, section and reason", () => {
    const doc = addMistakes(freshDoc(), [
      entry(),
      entry({ id: "g-1", kind: "grammar-mn", section: "grammar", level: "N3", reason: "grammar" }),
    ], 1_000);
    expect(activeMistakes(doc.mistakes, { section: "grammar" })).toHaveLength(1);
    expect(activeMistakes(doc.mistakes, { level: "N5" })).toHaveLength(1);
    expect(activeMistakes(doc.mistakes, { reason: "grammar" })[0].id).toBe("g-1");
  });
});

describe("SRS leech detection", () => {
  const card = (l: number, ph: Card["ph"] = "review"): Card => ({ ...newCard(), l, ph, n: 10, st: 2 });
  it("flags cards forgotten 3+ times", () => {
    const srs: Record<string, Card> = {
      a: card(3), b: card(2), c: card(5), d: card(4, "relearn"), e: card(9, "new"),
    };
    expect(leechCards(srs).map(([id]) => id)).toEqual(["c", "d", "a"]);
    expect(leechCards(srs, 5).map(([id]) => id)).toEqual(["c"]);
  });
});
