/**
 * Data pipeline-ийн нийтлэг, хатуу шалгалтууд.
 *
 * Эдгээр функцууд нь build эхлэхээс өмнө source, override, candidate
 * бүтцийг шалгана. Ингэснээр дутуу source-оор хуучин public/data-г
 * чимээгүй дарж бичихээс сэргийлнэ.
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const LEVELS = ["N5", "N4", "N3", "N2", "N1"];

export const REQUIRED_SOURCE_IDS = ["openjlpt", "kanji-data", "kanjivg", "jmdict"];

export class PipelineInputError extends Error {
  constructor(message) {
    super(message);
    this.name = "PipelineInputError";
  }
}

export async function readJsonStrict(file, label = file) {
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    throw new PipelineInputError(`${label} уншиж чадсангүй: ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new PipelineInputError(`${label} нь хүчинтэй JSON биш: ${error.message}`);
  }
}

export async function pathExists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * sources.lock.json нь build-ийн provenance юм. Хувилбар бүр sha256-тай,
 * огноо нь хүчинтэй байх ёстой; эс бөгөөс generated meta-д source version
 * metadata дутуу орж, release gate-ийг тойрч болно.
 */
export function parseSourceLock(value, label = "sources.lock.json") {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new PipelineInputError(`${label}: root object байх ёстой`);
  }
  for (const id of REQUIRED_SOURCE_IDS) {
    const source = value[id];
    if (source === null || typeof source !== "object" || Array.isArray(source)) {
      throw new PipelineInputError(`${label}: source "${id}" дутуу`);
    }
    if (source.id !== id) {
      throw new PipelineInputError(`${label}: "${id}".id нь "${source.id}" байна`);
    }
    for (const field of ["name", "url", "license"]) {
      assertNonEmptyString(source[field], `${label}: ${id}.${field}`);
    }
    if (!/^[a-f0-9]{64}$/i.test(String(source.sha256 ?? ""))) {
      throw new PipelineInputError(`${label}: ${id}.sha256 нь 64 hex тэмдэгт байх ёстой`);
    }
    if (!Number.isFinite(Date.parse(String(source.retrievedAt ?? "")))) {
      throw new PipelineInputError(`${label}: ${id}.retrievedAt нь хүчинтэй ISO огноо биш`);
    }
    try {
      new URL(source.url);
    } catch {
      throw new PipelineInputError(`${label}: ${id}.url нь хүчинтэй URL биш`);
    }
  }
  return value;
}

/**
 * Build-ийн цагийг source lock-оос гаргана. Ингэснээр ижил source-оос
 * хоёр удаа build хийхэд өөр output гарахгүй. SOURCE_DATE_EPOCH нь
 * reproducible build-ийн стандарт override юм.
 */
export function buildTimestamp(lock, env = process.env) {
  const epoch = env.SOURCE_DATE_EPOCH;
  if (epoch !== undefined && epoch !== "") {
    if (!/^\d+$/.test(epoch)) {
      throw new PipelineInputError("SOURCE_DATE_EPOCH нь Unix секунд (бүхэл тоо) байх ёстой");
    }
    return new Date(Number(epoch) * 1000).toISOString();
  }
  const dates = Object.values(lock)
    .map((source) => Date.parse(String(source?.retrievedAt ?? "")))
    .filter(Number.isFinite);
  if (!dates.length) return new Date(0).toISOString();
  return new Date(Math.max(...dates)).toISOString();
}

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * JSON текст доторх ижил object дахь давхардсан key-үүдийг олно.
 * JSON.parse давхардсан key-ийн сүүлчийн утгыг л үлдээдэг тул
 * override файлын алдааг илрүүлэхийн тулд тусдаа scan хийнэ.
 */
export function findDuplicateJsonKeys(text) {
  const duplicates = [];
  const stack = [];
  let inString = false;
  let escaped = false;
  let stringStart = -1;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
        const token = JSON.parse(text.slice(stringStart, i + 1));
        const top = stack[stack.length - 1];
        if (top?.kind === "object" && top.expectKey) {
          if (top.keys.has(token)) duplicates.push(token);
          else top.keys.add(token);
          top.expectKey = false;
        }
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      stringStart = i;
    } else if (ch === "{") {
      stack.push({ kind: "object", keys: new Set(), expectKey: true });
    } else if (ch === "[") {
      stack.push({ kind: "array" });
    } else if (ch === "}" || ch === "]") {
      stack.pop();
    } else if (ch === ",") {
      const top = stack[stack.length - 1];
      if (top?.kind === "object") top.expectKey = true;
    } else if (ch === ":") {
      const top = stack[stack.length - 1];
      if (top?.kind === "object") top.expectKey = false;
    }
  }

  return duplicates;
}

function assertNonEmptyString(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new PipelineInputError(`${label} нь хоосон бус string байх ёстой`);
  }
}

/**
 * content/en/overrides.json-ыг type, schema, duplicate key-ээр шалгана.
 * Null/array/буруу категори зэрэг бүх тохиолдолд тодорхой алдаа шиднэ.
 */
export function parseOverrides(text, label = "content/en/overrides.json") {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new PipelineInputError(`${label} нь хүчинтэй JSON биш: ${error.message}`);
  }

  const duplicateKeys = findDuplicateJsonKeys(text);
  if (duplicateKeys.length) {
    throw new PipelineInputError(`${label}: давхардсан override ID: ${duplicateKeys.join(", ")}`);
  }

  if (!isPlainObject(parsed)) {
    throw new PipelineInputError(`${label}: root object байх ёстой`);
  }

  const allowed = new Set(["vocab", "grammar"]);
  for (const category of Object.keys(parsed)) {
    if (!allowed.has(category)) {
      throw new PipelineInputError(`${label}: үл мэдэгдэх override категори "${category}"`);
    }
    if (!isPlainObject(parsed[category])) {
      throw new PipelineInputError(`${label}: "${category}" object байх ёстой`);
    }
  }

  for (const [id, meanings] of Object.entries(parsed.vocab ?? {})) {
    assertNonEmptyString(id, `${label} vocab ID`);
    if (!Array.isArray(meanings) || meanings.length === 0) {
      throw new PipelineInputError(`${label}: vocab override "${id}" нь хоосон бус string[] байх ёстой`);
    }
    for (const meaning of meanings) {
      assertNonEmptyString(meaning, `${label}: vocab override "${id}"-ийн утга`);
    }
  }

  for (const [id, meaning] of Object.entries(parsed.grammar ?? {})) {
    assertNonEmptyString(id, `${label} grammar ID`);
    assertNonEmptyString(meaning, `${label}: grammar override "${id}"-ийн утга`);
  }

  return parsed;
}

export async function loadOverrides(file) {
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    throw new PipelineInputError(`content/en/overrides.json уншиж чадсангүй: ${error.message}`);
  }
  return parseOverrides(text, path.relative(process.cwd(), file) || file);
}

/**
 * Override бүр эцсийн generated өгөгдөлд хэрэглэгдсэн эсэхийг шалгана.
 * ID солигдсон, устсан эсвэл typo гарсан override чимээгүй алга болохгүй.
 */
export function assertOverridesUsed(overrides, vocabByLevel, grammarByLevel) {
  const vocabIds = new Set();
  const grammarIds = new Set();
  for (const lv of LEVELS) {
    for (const item of vocabByLevel[lv] ?? []) vocabIds.add(item.id);
    for (const item of grammarByLevel[lv] ?? []) grammarIds.add(item.id);
  }

  const unused = [];
  for (const id of Object.keys(overrides.vocab ?? {})) {
    if (!vocabIds.has(id)) unused.push(`vocab:${id}`);
  }
  for (const id of Object.keys(overrides.grammar ?? {})) {
    if (!grammarIds.has(id)) unused.push(`grammar:${id}`);
  }
  if (unused.length) {
    throw new PipelineInputError(`Хэрэглэгдээгүй override ID: ${unused.join(", ")}`);
  }
}

const REQUIRED_OPENJLPT = [
  "data/json/meta.json",
  ...LEVELS.flatMap((lv) => {
    const level = lv.toLowerCase();
    return [
      `data/json/vocab/${level}.json`,
      `data/json/kanji/${level}.json`,
      `data/json/grammar/${level}.json`,
    ];
  }),
];

const REQUIRED_CONTENT = [
  "mn/vocab.json",
  "mn/kanji.json",
  "mn/grammar.json",
  "mn/vocab-draft.json",
  "mn/kanji-draft.json",
  "mn/terms.json",
  "mn/machine/vocab.json",
  "mn/machine/kanji.json",
  "mn/machine/grammar.json",
  "mn/machine/vex.json",
  "mn/machine/gex.json",
  "mn/reviews.json",
  "en/overrides.json",
];

function validateCandidateArray(candidates, label) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new PipelineInputError(`${label}: candidates.json хоосон эсвэл массив биш`);
  }
  candidates.forEach((candidate, index) => {
    const where = `${label}: candidates[${index}]`;
    if (!candidate || typeof candidate !== "object") {
      throw new PipelineInputError(`${where} object биш`);
    }
    assertNonEmptyString(candidate.w, `${where}.w`);
    assertNonEmptyString(candidate.r, `${where}.r`);
    if (!Array.isArray(candidate.en) || candidate.en.length === 0) {
      throw new PipelineInputError(`${where}.en хоосон бус string[] байх ёстой`);
    }
    if (!LEVELS.includes(candidate.lvl)) {
      throw new PipelineInputError(`${where}.lvl буруу: ${candidate.lvl}`);
    }
  });
}

/**
 * Fetch болон build-ийн заавал байх source/content файлуудыг шалгана.
 * Аль нэг source дутуу бол build огт эхлэхгүй.
 */
export async function assertPipelineInputs({ src, content, label = "Эх өгөгдөл" }) {
  for (const relative of REQUIRED_OPENJLPT) {
    const file = path.join(src, "openjlpt", relative);
    if (!(await pathExists(file))) {
      throw new PipelineInputError(`${label}: OpenJLPT файл дутуу — ${path.relative(src, file)}`);
    }
  }
  for (const relative of ["kanji-data/kanji.json", "sources.lock.json"]) {
    const file = path.join(src, relative);
    if (!(await pathExists(file))) {
      throw new PipelineInputError(`${label}: source файл дутуу — ${relative}`);
    }
  }
  const kanjivgDir = path.join(src, "kanjivg", "kanji");
  if (!(await pathExists(kanjivgDir))) {
    throw new PipelineInputError(`${label}: KanjiVG хавтас дутуу — kanjivg/kanji`);
  }

  const candidates = await readJsonStrict(
    path.join(src, "jamdict-data", "candidates.json"),
    "JMdict candidates",
  );
  validateCandidateArray(candidates, "JMdict candidates");

  for (const relative of REQUIRED_CONTENT) {
    const file = path.join(content, relative);
    if (!(await pathExists(file))) {
      throw new PipelineInputError(`${label}: content файл дутуу — ${relative}`);
    }
  }

  const machineFiles = [
    "mn/machine/vocab.json",
    "mn/machine/kanji.json",
    "mn/machine/grammar.json",
    "mn/machine/vex.json",
    "mn/machine/gex.json",
  ];
  for (const relative of machineFiles) {
    const value = await readJsonStrict(path.join(content, relative), relative);
    if (!isPlainObject(value) || Object.keys(value).length === 0) {
      throw new PipelineInputError(`${label}: ${relative} хоосон эсвэл object биш`);
    }
  }

  return { candidates };
}

export function exampleCounts(items) {
  const examples = items.flatMap((item) => (Array.isArray(item.ex) ? item.ex : []));
  const translated = examples.filter(
    (example) => typeof example.mn === "string" && example.mn.trim() !== "",
  ).length;
  return { total: examples.length, translated, missing: examples.length - translated };
}

export function assertExampleTranslations(vocabByLevel, grammarByLevel) {
  for (const lv of LEVELS) {
    const vocab = exampleCounts(vocabByLevel[lv] ?? []);
    if (vocab.missing) {
      throw new PipelineInputError(
        `MN орчуулга дутуу: vocab/${lv.toLowerCase()} жишээ ${vocab.missing}/${vocab.total}`,
      );
    }
    const grammar = exampleCounts(grammarByLevel[lv] ?? []);
    if (grammar.missing) {
      throw new PipelineInputError(
        `MN орчуулга дутуу: grammar/${lv.toLowerCase()} жишээ ${grammar.missing}/${grammar.total}`,
      );
    }
  }
}
