import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { glossHash } from "./mn-review.mjs";
import {
  assertOverridesUsed,
  buildTimestamp,
  findDuplicateJsonKeys,
  parseOverrides,
  parseSourceLock,
} from "./data-pipeline.mjs";

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BUILD = path.join(ROOT, "scripts", "build-data.mjs");
const I18N = path.join(ROOT, "src", "lib", "i18n.ts");
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];

const OVERRIDES = {
  vocab: { "988eff8e12": ["district", "county"] },
  grammar: {
    "to-iu-mono-da": "that's what (A) is; that's just how it is; that's really the way it is",
  },
};

const SOURCE_LOCK = Object.fromEntries(
  ["openjlpt", "kanji-data", "kanjivg", "jmdict"].map((id) => [
    id,
    {
      id,
      name: id,
      url: `https://example.com/${id}`,
      license: "test",
      sha256: "a".repeat(64),
      retrievedAt: "2026-01-01T00:00:00.000Z",
    },
  ]),
);

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function makeFixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "nihongo-pipeline-"));
  const src = path.join(root, "cache");
  const content = path.join(root, "content");
  const out = path.join(root, "public", "data");
  const report = path.join(root, "build-report.json");

  for (const lv of LEVELS) {
    await writeJson(path.join(src, "openjlpt", "data", "json", "vocab", `${lv}.json`), []);
    await writeJson(path.join(src, "openjlpt", "data", "json", "kanji", `${lv}.json`), []);
    await writeJson(path.join(src, "openjlpt", "data", "json", "grammar", `${lv}.json`), []);
  }
  await writeJson(path.join(src, "openjlpt", "data", "json", "meta.json"), { name: "fixture" });
  await writeJson(path.join(src, "openjlpt", "data", "json", "vocab", "n5.json"), [
    {
      id: "n5-neko",
      word: "ねこ",
      reading: "ねこ",
      romaji: "neko",
      meanings: ["cat"],
      pos: ["n"],
      examples: [{ ja: "ねこです。", furigana: "ねこです。", en: "It is a cat.", tatoeba_id: 1 }],
    },
  ]);
  await writeJson(path.join(src, "openjlpt", "data", "json", "vocab", "n2.json"), [
    {
      id: "988eff8e12",
      word: "郡",
      reading: "ぐん",
      romaji: "gun",
      meanings: ["country", "district"],
      pos: ["n"],
      examples: [{ ja: "郡です。", furigana: "郡です。", en: "It is a district.", tatoeba_id: 2 }],
    },
  ]);
  await writeJson(path.join(src, "openjlpt", "data", "json", "kanji", "n2.json"), [
    { kanji: "郡", on_yomi: ["ぐん"], kun_yomi: [], meanings: ["district"], strokes: 10 },
  ]);
  await writeJson(path.join(src, "openjlpt", "data", "json", "grammar", "n2.json"), [
    {
      id: "to-iu-mono-da",
      pattern: "〜というものだ",
      meaning: "that's really",
      formation: "Noun + というものだ",
      jlpt: "N2",
      examples: [
        {
          ja: "これは〜というものだ。",
          furigana: "これは〜というものだ。",
          en: "This is what it is.",
        },
      ],
    },
  ]);
  await writeJson(path.join(src, "kanji-data", "kanji.json"), {
    郡: {
      grade: 3,
      freq: 100,
      strokes: 10,
      meanings: ["district", "county"],
      readings_on: ["ぐん"],
      readings_kun: [],
    },
  });
  await mkdir(path.join(src, "kanjivg", "kanji"), { recursive: true });
  await writeJson(path.join(src, "jamdict-data", "candidates.json"), [
    { idseq: 1, w: "いぬ", r: "いぬ", en: ["dog"], pos: ["n"], lvl: "N5", isEx: 0 },
  ]);
  await writeJson(path.join(src, "sources.lock.json"), SOURCE_LOCK);

  await writeJson(path.join(content, "mn", "vocab.json"), {});
  await writeJson(path.join(content, "mn", "kanji.json"), {});
  await writeJson(path.join(content, "mn", "grammar.json"), {});
  await writeJson(path.join(content, "mn", "vocab-draft.json"), {});
  await writeJson(path.join(content, "mn", "kanji-draft.json"), {});
  await writeJson(path.join(content, "mn", "terms.json"), {});
  await writeJson(path.join(content, "mn", "machine", "vocab.json"), {
    "988eff8e12": "гүн; дүүрэг",
  });
  await writeJson(path.join(content, "mn", "machine", "kanji.json"), { 郡: "гүн" });
  await writeJson(path.join(content, "mn", "machine", "grammar.json"), {
    "to-iu-mono-da": "энэ бол тийм зүйл юм",
  });
  await writeJson(path.join(content, "mn", "machine", "vex.json"), {
    "ねこです。": "Муур юм.",
    "郡です。": "Гүн юм.",
  });
  await writeJson(path.join(content, "mn", "machine", "gex.json"), {
    "これは〜というものだ。": "Энэ бол тийм зүйл юм.",
  });
  await writeJson(path.join(content, "mn", "reviews.json"), { version: 1, records: {} });
  await writeJson(path.join(content, "en", "overrides.json"), OVERRIDES);
  await writeJson(path.join(content, "listening.json"), []);
  await writeJson(path.join(content, "reading.json"), []);
  await writeJson(path.join(content, "curriculum.json"), {});

  return { root, src, content, out, report };
}

async function runBuild(fixture, extraEnv = {}) {
  return run(process.execPath, [BUILD], {
    cwd: ROOT,
    env: {
      ...process.env,
      DATA_SOURCES_DIR: fixture.src,
      DATA_CONTENT_DIR: fixture.content,
      DATA_OUT_DIR: fixture.out,
      DATA_BUILD_REPORT: fixture.report,
      DATA_I18N_FILE: I18N,
      ...extraEnv,
    },
    maxBuffer: 16 * 1024 * 1024,
  });
}

async function snapshotOutput(dir) {
  const entries = [];
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(file);
      else entries.push(`${path.relative(dir, file)}:${createHash("sha256").update(await readFile(file)).digest("hex")}`);
    }
  }
  await walk(dir);
  return entries.sort();
}

async function expectBuildFailure(fixture, extraEnv = {}) {
  await expect(runBuild(fixture, extraEnv)).rejects.toMatchObject({ code: 1 });
  await expect(readFile(path.join(fixture.out, "sentinel.txt"), "utf8")).resolves.toBe("keep");
}

describe("data pipeline input validation", () => {
  it("detects duplicate JSON keys before JSON.parse hides them", () => {
    expect(findDuplicateJsonKeys('{"vocab":{"a":["x"],"a":["y"]}}')).toEqual(["a"]);
    expect(findDuplicateJsonKeys('{"vocab":{"a":["x"]},"grammar":{"b":"x"}}')).toEqual([]);
  });

  it("rejects invalid override types and unknown categories", () => {
    expect(() => parseOverrides('{"vocab":{"a":"not-an-array"}}')).toThrow(/string\[\]/);
    expect(() => parseOverrides('{"grammar":{"a":["not-a-string"]}}')).toThrow(/string/);
    expect(() => parseOverrides('{"typo":{}}')).toThrow(/үл мэдэгдэх/);
  });

  it("detects an override ID that never reached the generated corpus", () => {
    const byLevel = {
      N5: [{ id: "n5-neko" }],
      N4: [],
      N3: [],
      N2: [],
      N1: [],
    };
    expect(() => assertOverridesUsed(OVERRIDES, byLevel, { N5: [], N4: [], N3: [], N2: [], N1: [] })).toThrow(
      /988eff8e12/,
    );
  });

  it("rejects missing source version metadata", () => {
    expect(() => parseSourceLock({}, "sources.lock.json")).toThrow(/дутуу/);
    expect(() => parseSourceLock({ ...SOURCE_LOCK, jmdict: { ...SOURCE_LOCK.jmdict, sha256: "" } })).toThrow(/sha256/);
  });

  it("derives a deterministic build timestamp from the source lock", () => {
    expect(buildTimestamp(SOURCE_LOCK)).toBe("2026-01-01T00:00:00.000Z");
    expect(buildTimestamp(SOURCE_LOCK, { SOURCE_DATE_EPOCH: "1700000000" })).toBe("2023-11-14T22:13:20.000Z");
  });
});

describe("build-data integration", () => {
  let fixture;

  beforeEach(async () => {
    fixture = await makeFixture();
    await mkdir(fixture.out, { recursive: true });
    await writeFile(path.join(fixture.out, "sentinel.txt"), "keep", "utf8");
  });

  afterEach(async () => {
    await rm(fixture.root, { recursive: true, force: true });
  });

  it("preserves examples, stable MN maps, overrides, and meta counts", async () => {
    await runBuild(fixture);

    const vocabN2 = JSON.parse(await readFile(path.join(fixture.out, "vocab", "n2.json"), "utf8"));
    const grammarN2 = JSON.parse(await readFile(path.join(fixture.out, "grammar", "n2.json"), "utf8"));
    const meta = JSON.parse(await readFile(path.join(fixture.out, "index", "meta.json"), "utf8"));
    const gun = vocabN2.find((item) => item.id === "988eff8e12");
    const mono = grammarN2.find((item) => item.id === "to-iu-mono-da");

    expect(gun.en).toEqual(["district", "county"]);
    expect(gun.mn).toEqual(["гүн; дүүрэг"]);
    expect(gun.ex[0].mn).toBe("Гүн юм.");
    expect(mono.en).toBe(OVERRIDES.grammar["to-iu-mono-da"]);
    expect(mono.mn).toBe("энэ бол тийм зүйл юм");
    expect(mono.ex[0].mn).toBe("Энэ бол тийм зүйл юм.");
    expect(meta.counts.vocabExampleMn).toBe(meta.counts.vocabExampleTotal);
    expect(meta.counts.grammarExampleMn).toBe(meta.counts.grammarExampleTotal);
    expect(meta.counts.vocabDraft).toBe(0);
    expect(meta.counts.kanjiDraft).toBe(0);
    expect(meta.counts.byLevel.vocab).toEqual({ N5: 2, N4: 0, N3: 0, N2: 1, N1: 0 });
    await expect(readFile(path.join(fixture.out, "sentinel.txt"), "utf8")).rejects.toThrow();
  });

  it("fails before writing when candidates are missing", async () => {
    await rm(path.join(fixture.src, "jamdict-data", "candidates.json"));
    await expectBuildFailure(fixture);
  });

  it("fails before writing when a required source is missing", async () => {
    await rm(path.join(fixture.src, "openjlpt", "data", "json", "grammar", "n1.json"));
    await expectBuildFailure(fixture);
  });

  it("fails before writing when the MN example source is missing", async () => {
    await rm(path.join(fixture.content, "mn", "machine", "vex.json"));
    await expectBuildFailure(fixture);
  });

  it("fails before writing when an override is unused", async () => {
    await writeJson(path.join(fixture.content, "en", "overrides.json"), {
      ...OVERRIDES,
      vocab: { ...OVERRIDES.vocab, deadbeef: ["unused"] },
    });
    await expectBuildFailure(fixture);
  });

  it("fails before writing when an override has an invalid type", async () => {
    await writeJson(path.join(fixture.content, "en", "overrides.json"), {
      ...OVERRIDES,
      grammar: { "to-iu-mono-da": ["array-is-invalid"] },
    });
    await expectBuildFailure(fixture);
  });

  it("keeps the old output when staged validation fails", async () => {
    await expectBuildFailure(fixture, { DATA_I18N_FILE: path.join(fixture.root, "missing-i18n.ts") });
  });

  it("applies a reviewed gloss only when its candidate hash matches", async () => {
    const current = "гүн; дүүрэг";
    await writeJson(path.join(fixture.content, "mn", "reviews.json"), {
      version: 1,
      records: {
        "988eff8e12": {
          status: "reviewed",
          word: "郡",
          reading: "ぐん",
          english: ["district", "county"],
          candidateGloss: current,
          candidateHash: glossHash(current),
          reviewedGloss: "дүүрэг",
          reviewedHash: glossHash("дүүрэг"),
          source: "test",
          reviewedAt: "2026-01-01T00:00:00.000Z",
        },
      },
    });
    await runBuild(fixture);

    const vocabN2 = JSON.parse(await readFile(path.join(fixture.out, "vocab", "n2.json"), "utf8"));
    const gun = vocabN2.find((item) => item.id === "988eff8e12");
    expect(gun.mn).toEqual(["дүүрэг"]);
    expect(gun.mq).toBe("curated");
  });

  it("rejects a review whose candidate hash is stale", async () => {
    await writeJson(path.join(fixture.content, "mn", "reviews.json"), {
      version: 1,
      records: {
        "988eff8e12": {
          status: "reviewed",
          word: "郡",
          reading: "ぐん",
          english: ["district", "county"],
          candidateGloss: "stale value",
          candidateHash: glossHash("stale value"),
          reviewedGloss: "дүүрэг",
          reviewedHash: glossHash("дүүрэг"),
          source: "test",
          reviewedAt: "2026-01-01T00:00:00.000Z",
        },
      },
    });
    await expectBuildFailure(fixture);
  });

  it("produces identical output when source versions are unchanged", async () => {
    await runBuild(fixture);
    const first = await snapshotOutput(fixture.out);
    await runBuild(fixture);
    const second = await snapshotOutput(fixture.out);
    expect(second).toEqual(first);
  });

  it("fails when an example is missing its Japanese text", async () => {
    const file = path.join(fixture.src, "openjlpt", "data", "json", "vocab", "n5.json");
    const items = JSON.parse(await readFile(file, "utf8"));
    items[0].examples[0].ja = "";
    await writeJson(file, items);
    await expectBuildFailure(fixture);
  });

  it("fails when machine translations fall back to index keys", async () => {
    await writeJson(path.join(fixture.content, "mn", "machine", "vocab.json"), {
      "0": "индекс-түлхүүр",
      "988eff8e12": "гүн",
    });
    await expectBuildFailure(fixture);
  });
});
