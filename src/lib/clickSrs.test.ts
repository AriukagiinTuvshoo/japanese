import { describe, expect, it } from "vitest";
import { queueSrsIds, vocabSrsId, hasSrsCard } from "./clickSrs";
import { newCard, schedule, type Card } from "./srs";

describe("queueSrsIds", () => {
  it("шинэ картыг нэмж, давхардлыг алгасна", () => {
    const first = queueSrsIds({}, ["v1", "v2"], 1_000);
    expect(first.added).toEqual(["v1", "v2"]);
    expect(first.skipped).toEqual([]);
    expect(Object.keys(first.srs)).toEqual(["v1", "v2"]);
    expect(first.srs.v1.ph).toBe("new");
    expect(first.srs.v1.n).toBe(0);

    const second = queueSrsIds(first.srs, ["v2", "v3"], 2_000);
    expect(second.added).toEqual(["v3"]);
    expect(second.skipped).toEqual(["v2"]);
  });

  it("байгаа картын хуваарийг хөндөхгүй (давхар даралт)", () => {
    const studied: Card = schedule(newCard(), 2, { now: 1_000 });
    const srs = { v1: studied };
    const res = queueSrsIds(srs, ["v1"], 9_999);
    expect(res.added).toEqual([]);
    expect(res.srs.v1).toBe(studied);
    expect(res.srs.v1.n).toBe(studied.n);
    expect(hasSrsCard(res.srs, "v1")).toBe(true);
  });

  it("SRS id нь vocab id, байхгүй бол үг өөрөө", () => {
    expect(vocabSrsId({ id: "abc", w: "水" })).toBe("abc");
    expect(vocabSrsId({ w: " 水 " })).toBe("水");
  });
});
