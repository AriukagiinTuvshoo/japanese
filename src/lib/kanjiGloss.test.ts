import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Kanji } from "./types";

const LEVEL_FILES = ["n5", "n4", "n3", "n2", "n1"] as const;
const all = LEVEL_FILES.flatMap((l) =>
  JSON.parse(readFileSync(`public/data/kanji/${l}.json`, "utf8")) as Kanji[],
);

const isMongolian = (value: string) => /[А-Яа-яӨөҮүЁё]/.test(value);

describe("kanji glosses", () => {
  it("gives every kanji a Mongolian meaning", () => {
    const missing = all.filter((k) => !(k.mn ?? []).join(" ").trim() || !isMongolian(k.mn.join(" ")));
    expect(missing.map((k) => k.k)).toEqual([]);
  });

  it("gives every example word a Mongolian gloss", () => {
    const missing = all.flatMap((k) =>
      (k.w ?? [])
        .filter((w) => !w.mn?.trim() || !isMongolian(w.mn))
        .map((w) => `${k.k}:${w.w}`),
    );
    expect(missing).toEqual([]);
  });

  it("keeps the panel word list filled for every kanji", () => {
    expect(all.every((k) => Array.isArray(k.w))).toBe(true);
  });
});
