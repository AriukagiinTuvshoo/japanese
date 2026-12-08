import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { href, parseHash, routeArg, routeLevel } from "./routes";

interface ReadingSeed { id: string; level: string }
interface ListeningLibrary { lessons: { id: string; level: string }[] }
interface GrammarSeed { id: string; lvl?: string }

const reading = JSON.parse(readFileSync("content/reading.json", "utf-8")) as ReadingSeed[];
const listening = JSON.parse(readFileSync("public/data/listening/lessons.json", "utf-8")) as ListeningLibrary;
const grammar = ["n1", "n2", "n3", "n4", "n5"].flatMap((l) =>
  JSON.parse(readFileSync(`public/data/grammar/${l}.json`, "utf-8")) as GrammarSeed[]);

describe("hash router — detail routes", () => {
  it("`#/reading/read-n2-2` нь reading detail route болж задарна", () => {
    const r = parseHash("#/reading/read-n2-2");
    expect(r.name).toBe("reading");
    expect(routeArg(r)).toBe("read-n2-2");
  });

  it("href() нь замын `/`-ыг кодлохгүй (эвдэрхий `%2F` линкийн regression)", () => {
    expect(href("reading/read-n2-2")).toBe("#/reading/read-n2-2");
    const r = parseHash(href("reading/read-n2-2"));
    expect(r.name).toBe("reading");
    expect(routeArg(r)).toBe("read-n2-2");
    /* Хоёр хэлбэр ижил хаяг руу очих ёстой. */
    expect(href("reading", "read-n2-2")).toBe(href("reading/read-n2-2"));
  });

  it("жагсаалт ба detail-ыг зөв ялгана", () => {
    expect(routeArg(parseHash("#/reading"))).toBeUndefined();
    expect(parseHash("#/reading?level=N2").name).toBe("reading");
    expect(routeArg(parseHash("#/reading?level=N2"))).toBeUndefined();
    expect(routeArg(parseHash("#/reading/read-n2-2?level=N2"))).toBe("read-n2-2");
    expect(routeLevel(parseHash("#/reading/read-n2-2?level=N2"))).toBe("N2");
  });

  it("талбарын тэмдэгт ба query-г хадгална", () => {
    expect(href("kanji", "日")).toBe("#/kanji/%E6%97%A5");
    expect(routeArg(parseHash(href("kanji", "日")))).toBe("日");
    expect(href("grammar?level=N2", "ni-saishite")).toBe("#/grammar/ni-saishite?level=N2");
    expect(href("vocab?level=N5", "abc")).toBe("#/vocab/abc?level=N5");
  });

  it("үл мэдэгдэх ID нь route-оор дамжина — component 404 биш, эелдэг fallback харуулна", () => {
    const r = parseHash("#/reading/read-n2-99");
    expect(r.name).toBe("reading");
    expect(routeArg(r)).toBe("read-n2-99");
  });
});

describe("link integrity — контентын ID бүр жинхэнэ route болно", () => {
  it("reading: бүх seed ID (read-n2-2 орно) detail route болно", () => {
    expect(reading.length).toBeGreaterThan(0);
    expect(reading.some((p) => p.id === "read-n2-2")).toBe(true);
    for (const p of reading) {
      for (const link of [href("reading", p.id), href(`reading/${p.id}`)]) {
        const r = parseHash(link);
        expect(r.name, link).toBe("reading");
        expect(routeArg(r), link).toBe(p.id);
      }
    }
  });

  it("listening: Phase 3-ийн TTS сангийн бүх хичээл detail route болно", () => {
    expect(listening.lessons.length).toBeGreaterThan(0);
    for (const l of listening.lessons) {
      const r = parseHash(href("listening", l.id));
      expect(r.name).toBe("listening");
      expect(routeArg(r)).toBe(l.id);
    }
  });

  it("grammar: бүх N5–N1 дүрэм level-тэйгээ нээгдэнэ", () => {
    expect(grammar.length).toBeGreaterThan(0);
    for (const g of grammar) {
      const r = parseHash(href(`grammar?level=${g.lvl}`, g.id));
      expect(r.name).toBe("grammar");
      expect(routeArg(r)).toBe(g.id);
    }
  });
});
