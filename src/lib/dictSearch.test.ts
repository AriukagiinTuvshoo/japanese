import { describe, expect, it } from "vitest";
import { searchDictionary } from "./dictSearch";
import type { Grammar, SearchIndex } from "./types";

const index: SearchIndex = {
  v: [
    ["症状", "しょうじょう", "шинж тэмдэг", "N3", 1, "v1"],
    ["会う", "あう", "уулзах", "N5", 0, "v2"],
    ["青", "あお", "цэнхэр", "N5", 0, "v3"],
    ["赤", "あか", "улаан", "N5", 0, "v4"],
    ["秋", "あき", "намар", "N5", 0, "v5"],
    ["朝", "あさ", "өглөө", "N5", 0, "v6"],
    ["遊ぶ", "あそぶ", "тоглох", "N5", 0, "v7"],
  ],
  k: [["症", "しょう", "шинж тэмдэг", "N3", 10]],
  g: [],
};

describe("searchDictionary", () => {
  it("q=症状 returns only related entries, no unrelated N5 words", () => {
    const res = searchDictionary(index, [] as Grammar[], "症状", "jp-mn");
    const words = res.vocab.map((x) => x.w);
    expect(words).toContain("症状");
    for (const bad of ["会う", "青", "赤", "秋", "朝", "遊ぶ"]) {
      expect(words).not.toContain(bad);
    }
    expect(res.vocab.length).toBeLessThanOrEqual(2);
  });

  it("exact match ranks first", () => {
    const res = searchDictionary(index, [] as Grammar[], "会う", "jp-mn");
    expect(res.vocab[0]?.w).toBe("会う");
  });

  it("empty query returns empty", () => {
    const res = searchDictionary(index, [] as Grammar[], "   ", "jp-mn");
    expect(res.vocab).toHaveLength(0);
    expect(res.kanji).toHaveLength(0);
  });
});
