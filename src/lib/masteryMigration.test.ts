import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, freshDoc, type Doc } from "./doc";
import { decodeDoc, docsEqual, mergeDocs } from "./storage";
import { applyImport, inspectImport } from "./importProgress";
import { mistakePasses, isMistakeActive, srsKeysToAdd } from "./mistakes";
import { CONTRASTS, contrastFor, oppositeSide } from "./grammarContrast";

/**
 * Phase 4 JSON export/import — Алдааны дэвтэр, шалгалтын түүх, adaptive
 * тохиргоо нь хуучин (v5/v6) нөөцөөс алдагдахгүй, шинэ талбарууд normalize
 * болж, 2-pass төлөв зөв шилждэг.
 */

const v6Doc = (): Record<string, unknown> => {
  const base = freshDoc() as unknown as Record<string, unknown>;
  return {
    ...base,
    v: 6,
    mistakes: [{
      id: "v-jm-old", kind: "vocab-jp-mn", level: "N5", prompt: "学生", answer: "оюутан", given: "багш",
      at: 5_000, count: 3, resolved: 1,
      /* Хуучин бичлэгт snapshot/шалтгаан/хэсэг байхгүй. */
    }],
    exams: [{
      id: "e-old", level: "N5", at: 4_000, total: 90, max: 180, passed: true, minutes: 35, mock: true,
      sections: [{ name: "Хэлний мэдлэг · Уншлага", correct: 12, total: 20, score: 72, max: 120 }],
      mode: "full", verdict: "pass",
    }],
    profile: { ...(base.profile as Record<string, unknown>), dailyGoal: 15 },
  };
};

describe("backward-compatible JSON migration", () => {
  it("imports a v6 backup, mapping resolved → passes and keeping exams", () => {
    const res = decodeDoc(JSON.stringify(v6Doc()));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.migrated).toBe(true);
    expect(res.doc.v).toBe(SCHEMA_VERSION);

    const m = res.doc.mistakes[0];
    expect(m.passes).toBe(1);
    expect(m.resolved).toBe(1);
    expect(mistakePasses(m)).toBe(1);
    expect(isMistakeActive(m)).toBe(true);
    expect(m.section).toBeUndefined(); // таамаглахгүй
    expect(res.doc.exams[0].verdict).toBe("pass");
    expect(res.doc.profile.dailyGoal).toBe(15);
  });

  it("exports and re-imports the new fields without loss", () => {
    const res = decodeDoc(JSON.stringify({
      ...v6Doc(),
      v: SCHEMA_VERSION,
      mistakes: [{
        id: "g-1", kind: "grammar-mn", level: "N3", prompt: "〜わけだ", answer: "тийм байх нь ойлгомжтой",
        given: "тийм биш", at: 9_000, count: 2, passes: 1, section: "grammar", source: "sprint",
        reason: "grammar", options: ["a", "b", "c"], answerIndex: 0, explain: "логик дүгнэлт",
      }],
    }));
    if (!res.ok) throw new Error("decode failed");
    const exported = JSON.stringify(res.doc);
    const again = decodeDoc(exported);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(docsEqual(res.doc, again.doc)).toBe(true);
    expect(again.doc.mistakes[0]).toMatchObject({
      id: "g-1", passes: 1, section: "grammar", source: "sprint", reason: "grammar",
      answerIndex: 0, explain: "логик дүгнэлт",
    });
  });

  it("merges a stale v6 snapshot without resurrecting graduated items or losing new ones", () => {
    const imported = decodeDoc(JSON.stringify(v6Doc()));
    if (!imported.ok) throw new Error("decode failed");
    const current: Doc = {
      ...imported.doc,
      mistakes: [
        ...imported.doc.mistakes,
        { id: "new-1", kind: "grammar-mn", level: "N5", prompt: "p", answer: "a", given: "b", at: 8_000, count: 1, section: "grammar" },
      ],
    };
    const merged = mergeDocs(current, imported.doc);
    expect(merged.mistakes.map((m) => m.id).sort()).toEqual(["new-1", "v-jm-old"]);
    expect(merged.mistakes.find((m) => m.id === "v-jm-old")?.passes).toBe(1);
  });

  it("imports through the Phase 4 entry points (inspect + merge/replace)", () => {
    const raw = JSON.stringify(v6Doc());
    const inspected = inspectImport(raw);
    expect(inspected.ok).toBe(true);
    if (!inspected.ok) return;
    const merged = applyImport(freshDoc(), inspected.doc, "merge", 10_000);
    expect(merged.exams).toHaveLength(1);
    const replaced = applyImport(freshDoc(), inspected.doc, "replace", 11_000);
    expect(replaced.mistakes[0].passes).toBe(1);

    const pushed = srsKeysToAdd(replaced.mistakes, {});
    expect(pushed.added.map((x) => x.key)).toEqual(["v-jm-old"]);
  });

  it("rejects corrupt or future backups without touching the bank", () => {
    expect(decodeDoc("{not json").ok).toBe(false);
    const future = decodeDoc(JSON.stringify({ ...freshDoc(), v: SCHEMA_VERSION + 5 }));
    expect(future.ok).toBe(false);
  });
});

describe("grammar contrast data", () => {
  it("has unique pairs with valid checks and type-stable sides", () => {
    expect(CONTRASTS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(CONTRASTS.map((c) => c.id)).size).toBe(CONTRASTS.length);
    for (const c of CONTRASTS) {
      expect(c.a.id).not.toBe(c.b.id);
      expect(c.check.options.length).toBeGreaterThanOrEqual(3);
      expect(c.check.answer).toBeGreaterThanOrEqual(0);
      expect(c.check.answer).toBeLessThan(c.check.options.length);
      expect(c.rule.length).toBeGreaterThan(10);
      expect(c.nuance.length).toBeGreaterThan(10);
    }
  });

  it("resolves each side of a pair and finds contrasts by grammar id", () => {
    const c = CONTRASTS[0];
    expect(contrastFor(c.a.id)).toContain(c);
    expect(contrastFor(c.b.id)).toContain(c);
    expect(oppositeSide(c, c.a.id).id).toBe(c.b.id);
    expect(contrastFor("no-such-grammar")).toEqual([]);
  });
});
