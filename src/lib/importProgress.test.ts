import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, SCHEMA_VERSION, freshDoc, type Doc } from "./doc";
import { applyImport, inspectImport, MAX_IMPORT_BYTES } from "./importProgress";

const doc = (over: Partial<Doc> = {}): Doc => ({
  ...freshDoc("Төвшин"),
  profile: { ...DEFAULT_PROFILE, name: "Төвшин", onboarded: true },
  ...over,
});

describe("inspectImport", () => {
  it("хүчинтэй нөөцийг schema-аар уншина", () => {
    const src = doc({ xp: 240, srs: { w1: { due: 0, st: 1, df: 5, n: 0, l: 0, last: 0, ph: "new", streak: 0, h: [] } } });
    const res = inspectImport(JSON.stringify(src));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.summary).toMatchObject({ version: SCHEMA_VERSION, srsCards: 1, xp: 240, name: "Төвшин" });
  });

  it("хог JSON, массив, хоосон, хэт том файлыг татгалзана", () => {
    expect(inspectImport("not json")).toMatchObject({ ok: false, reason: "invalid-json" });
    expect(inspectImport("[]")).toMatchObject({ ok: false, reason: "not-object" });
    expect(inspectImport(JSON.stringify({ hello: "world" }))).toMatchObject({ ok: false, reason: "not-object" });
    expect(inspectImport("")).toMatchObject({ ok: false, reason: "empty" });
    expect(inspectImport("x".repeat(MAX_IMPORT_BYTES + 1))).toMatchObject({ ok: false, reason: "too-large" });
  });

  it("ирээдүйн schema хувилбарыг татгалзана", () => {
    const res = inspectImport(JSON.stringify({ ...doc(), v: SCHEMA_VERSION + 1 }));
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.reason).toBe("future");
    expect(res.message).toContain(`v${SCHEMA_VERSION + 1}`);
  });
});

describe("applyImport", () => {
  const local = doc({
    xp: 500,
    srs: { localCard: { due: 0, st: 3, df: 5, n: 2, l: 0, last: 10, ph: "review", streak: 1, h: [2] } },
    updatedAt: 5_000,
  });
  const incoming = doc({
    xp: 120,
    srs: { remoteCard: { due: 0, st: 2, df: 5, n: 1, l: 0, last: 20, ph: "review", streak: 1, h: [2] } },
    updatedAt: 9_000,
  });

  it("merge нь хоёр талын SRS-ийг нэгтгэж, локал ахицыг хадгална", () => {
    const merged = applyImport(local, incoming, "merge", 42_000);
    expect(Object.keys(merged.srs).sort()).toEqual(["localCard", "remoteCard"]);
    // mergeDocs нь activity-ийн XP-г хамгийн өндрөөр нь хадгална — локал 500 алдагдахгүй.
    expect(merged.xp).toBe(500);
    expect(merged.updatedAt).toBe(42_000);
  });

  it("replace нь бүхэлд нь сольж, шинэ updatedAt тавина", () => {
    const replaced = applyImport(local, incoming, "replace", 42_000);
    expect(Object.keys(replaced.srs)).toEqual(["remoteCard"]);
    expect(replaced.xp).toBe(120);
    expect(replaced.updatedAt).toBe(42_000);
  });
});
