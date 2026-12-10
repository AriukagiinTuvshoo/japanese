import { describe, expect, it } from "vitest";
import { LEVEL_JP, LEVEL_LABEL, needsReading } from "./text";
import { LEVELS, LEVEL_META } from "../data/levels";

describe("needsReading", () => {
  it("hides the reading when the term has no kanji", () => {
    expect(needsReading("あいかわらず", "あいかわらず")).toBe(false);
    expect(needsReading("アイデア", "アイデア")).toBe(false);
    expect(needsReading("あさって", "あさって")).toBe(false);
  });

  it("keeps the reading when kanji need one", () => {
    expect(needsReading("会う", "あう")).toBe(true);
    expect(needsReading("相変わらず", "あいかわらず")).toBe(true);
    expect(needsReading("大人", "おとな")).toBe(true);
  });

  it("ignores missing or identical readings", () => {
    expect(needsReading("会う", "")).toBe(false);
    expect(needsReading("会う", null)).toBe(false);
    expect(needsReading("会う", undefined)).toBe(false);
    expect(needsReading("{会|あ}う", "あう")).toBe(true);
  });
});

describe("JLPT level labels", () => {
  it("maps N5–N1 to the standard Japanese labels", () => {
    expect(LEVEL_JP).toEqual({ N5: "入門", N4: "初級", N3: "中級", N2: "中上級", N1: "上級" });
    expect(LEVELS.map((l) => LEVEL_JP[l])).toEqual(["入門", "初級", "中級", "中上級", "上級"]);
  });

  it("keeps 上級 only for N1", () => {
    expect(LEVELS.filter((l) => LEVEL_JP[l] === "上級")).toEqual(["N1"]);
  });

  it("matches the level data used by the plan and profile screens", () => {
    for (const l of LEVELS) expect(LEVEL_META[l].jp).toBe(LEVEL_JP[l]);
  });

  it("has a Mongolian and English label for every level", () => {
    for (const l of LEVELS) {
      expect(LEVEL_LABEL.mn[l]?.length).toBeGreaterThan(0);
      expect(LEVEL_LABEL.en[l]?.length).toBeGreaterThan(0);
    }
  });

  /* Нүүр, MockExam, Plan бүгд нэг нэрийг харуулах ёстой — өмнө нь
     «Дунд-дээд» ба «Дунд-ахисан» гэж хоёр өөр нэр зэрэг харагддаг байв. */
  it("uses the same name as the level data on every screen", () => {
    for (const l of LEVELS) {
      expect(LEVEL_LABEL.mn[l]).toBe(LEVEL_META[l].name);
      expect(LEVEL_LABEL.en[l]).toBe(LEVEL_META[l].nameEn);
    }
  });
});
