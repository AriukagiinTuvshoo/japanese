import { describe, expect, it } from "vitest";
import type { Kanji } from "./types";
import {
  filterKanji,
  glossLanguage,
  parseKanjiExplorerQuery,
  selectedKanji,
  sortKanji,
} from "./kanjiExplorer";

const makeKanji = (over: Partial<Kanji>): Kanji => ({
  k: "日",
  lvl: "N5",
  lvlSrc: "jlpt",
  s: 4,
  g: 1,
  f: 1,
  en: ["day", "sun"],
  mn: ["өдөр", "нар"],
  mq: "draft",
  on: ["にち", "じつ"],
  kun: ["ひ", "か"],
  rad: "日",
  w: [],
  mn_mem: null,
  src: "test",
  sid: "日",
  ...over,
});

const items = [
  makeKanji({ k: "日" }),
  makeKanji({ k: "月", s: 4, g: 1, f: 2, en: ["moon"], mn: ["сар"], on: ["げつ"], kun: ["つき"], rad: "月" }),
  makeKanji({ k: "火", s: 4, g: 1, f: 3, en: ["fire"], mn: ["гал"], on: ["か"], kun: ["ひ"], rad: "火" }),
];

describe("kanji explorer", () => {
  it("parses safe defaults and validates query values", () => {
    expect(parseKanjiExplorerQuery({})).toMatchObject({
      q: "",
      rad: "all",
      state: "all",
      sort: "freq",
      view: "grid",
      page: 1,
    });
    expect(parseKanjiExplorerQuery({ view: "cards", state: "learning", sort: "stroke", page: "2", sel: "党" })).toMatchObject({
      view: "cards",
      state: "learning",
      sort: "stroke",
      page: 2,
      sel: "党",
    });
    expect(parseKanjiExplorerQuery({ view: "bad", state: "bad", sort: "bad", page: "-2", sel: "日本" })).toMatchObject({
      view: "grid",
      state: "all",
      sort: "freq",
      page: 1,
    });
    expect(parseKanjiExplorerQuery({ view: "bad", sel: "日本" }).sel).toBeUndefined();
  });

  it("filters by character, reading, meaning, radical and SRS state", () => {
    expect(filterKanji(items, { q: "月", rad: "all", state: "all" }, {}, [])).toHaveLength(1);
    expect(filterKanji(items, { q: "つき", rad: "all", state: "all" }, {}, [])[0].k).toBe("月");
    expect(filterKanji(items, { q: "fire", rad: "all", state: "all" }, {}, [])[0].k).toBe("火");
    expect(filterKanji(items, { q: "", rad: "火", state: "all" }, {}, [])[0].k).toBe("火");
    expect(filterKanji(items, { q: "", rad: "all", state: "fav" }, {}, ["月"])[0].k).toBe("月");
    expect(filterKanji(items, { q: "missing", rad: "all", state: "all" }, {}, [])).toHaveLength(0);
  });

  it("sorts without mutating the source and keeps source order for level", () => {
    const byStroke = sortKanji(items, "stroke");
    expect(byStroke).toHaveLength(3);
    expect(sortKanji([...items].reverse(), "level").map((k) => k.k)).toEqual(["火", "月", "日"]);
    expect(items.map((k) => k.k)).toEqual(["日", "月", "火"]);
  });

  it("selects by stable character and classifies gloss language", () => {
    expect(selectedKanji(items, "月")?.k).toBe("月");
    expect(selectedKanji(items, "missing")).toBeUndefined();
    expect(glossLanguage("сар")).toBe("mn");
    expect(glossLanguage("moon")).toBe("en");
    expect(glossLanguage("")).toBe("unknown");
    expect(glossLanguage(null)).toBe("unknown");
  });
});
