import { describe, expect, it } from "vitest";
import {
  applyReviewedGloss,
  glossHash,
  parseReviewStore,
  primaryGloss,
  reviewStatus,
  serializeReviewStore,
  validateReviewStore,
} from "./mn-review.mjs";

const BASE = {
  status: "reviewed",
  word: "花火",
  reading: "はなび",
  english: ["fireworks"],
  candidateGloss: "цэнхэр",
  candidateHash: glossHash("цэнхэр"),
  reviewedGloss: "галын цэцэг",
  reviewedHash: glossHash("галын цэцэг"),
  source: "test",
  reviewedAt: "2026-11-10T00:00:00.000Z",
};

const vocab = {
  id: "test-id",
  w: "花火",
  r: "はなび",
  en: ["fireworks"],
  mn: ["цэнхэр"],
  mq: "draft",
};

function store(record) {
  return { version: 1, records: { "test-id": record } };
}

describe("Mongolian review store", () => {
  it("binds candidate and reviewed values to their hashes", () => {
    const parsed = parseReviewStore(JSON.stringify(store(BASE)));
    expect(glossHash(BASE.candidateGloss)).toBe(BASE.candidateHash);
    expect(glossHash(BASE.reviewedGloss)).toBe(BASE.reviewedHash);
    expect(parsed.records["test-id"].status).toBe("reviewed");
  });

  it("rejects duplicate keys, index keys, tampered hashes, and empty reviewed values", () => {
    const duplicate = '{"version":1,"records":{"a":{"status":"reviewed"},"a":{"status":"reviewed"}}}';
    expect(() => parseReviewStore(duplicate)).toThrow(/давхардсан/);
    expect(() => parseReviewStore(JSON.stringify({ version: 1, records: { 123: BASE } }))).toThrow(
      /index-based/,
    );
    expect(() => parseReviewStore(JSON.stringify(store({ ...BASE, candidateHash: "0".repeat(64) })))).toThrow(
      /candidateHash/,
    );
    expect(() => parseReviewStore(JSON.stringify(store({ ...BASE, reviewedGloss: "" })))).toThrow(
      /reviewedGloss/,
    );
  });

  it("invalidates a review when the candidate or reviewed value changes", () => {
    expect(reviewStatus(BASE, "цэнхэр")).toBe("pending");
    expect(reviewStatus(BASE, "галын цэцэг")).toBe("reviewed");
    expect(reviewStatus(BASE, "өөр утга")).toBe("stale");
    expect(reviewStatus({ ...BASE, status: "rejected", reviewedGloss: null, reviewedHash: null }, "цэнхэр")).toBe(
      "rejected",
    );
    expect(reviewStatus({ ...BASE, status: "rejected", reviewedGloss: null, reviewedHash: null }, "өөр утга")).toBe(
      "stale",
    );
  });

  it("applies only the exact reviewed candidate, never a stale record", () => {
    expect(applyReviewedGloss(BASE, "цэнхэр")).toBe("галын цэцэг");
    expect(applyReviewedGloss(BASE, "өөр утга")).toBeNull();
    expect(applyReviewedGloss({ ...BASE, status: "rejected" }, "цэнхэр")).toBeNull();
  });

  it("reports orphan and stale records against the corpus", () => {
    const byId = new Map([[vocab.id, vocab]]);
    const pending = validateReviewStore({ "test-id": BASE }, byId);
    expect(pending.statuses.pending).toBe(1);
    expect(pending.issues[0]).toMatch(/apply хийгдээгүй/);

    const orphan = validateReviewStore({ missing: BASE }, byId);
    expect(orphan.issues[0]).toMatch(/corpus-д байхгүй/);

    const stale = validateReviewStore(
      { "test-id": BASE },
      new Map([[vocab.id, { ...vocab, mn: ["өөр утга"] }]]),
    );
    expect(stale.statuses.stale).toBe(1);
    expect(stale.issues[0]).toMatch(/review хүчингүй/);
  });

  it("accepts a reviewed value after the build applies it, and keeps field checks", () => {
    const applied = { ...vocab, mn: [BASE.reviewedGloss], mq: "curated" };
    const ok = validateReviewStore({ "test-id": BASE }, new Map([[vocab.id, applied]]));
    expect(ok.issues).toEqual([]);
    expect(ok.statuses.reviewed).toBe(1);

    const mismatch = validateReviewStore(
      { "test-id": { ...BASE, word: "別" } },
      new Map([[vocab.id, applied]]),
    );
    expect(mismatch.issues.some((issue) => issue.includes("word"))).toBe(true);
  });

  it("has a stable primary gloss lookup and deterministic serialization", () => {
    expect(primaryGloss({ mn: ["монгол"], en: ["english"] })).toBe("монгол");
    expect(primaryGloss({ mn: [], en: ["english"] })).toBe("english");
    expect(primaryGloss({})).toBe("");
    const serialized = serializeReviewStore({
      records: { z: BASE, a: { ...BASE, word: "別" } },
    });
    const reparsed = parseReviewStore(serialized);
    expect(Object.keys(reparsed.records)).toEqual(["a", "z"]);
    expect(serializeReviewStore(reparsed)).toBe(serialized);
  });
});
