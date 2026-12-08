/**
 * GOLDEN SET ХҮНИЙ ХЯНАЛТЫН ЦЭВЭР ЛОГИК.
 * ------------------------------------------------------------------
 * `scripts/review-mn.mjs` нь бүх 10,461 үгийн review store (`reviews.json`)-ыг
 * удирддаг бол энэ модуль нь **200 зүйлийн Golden Slice**-ийн хүний шийдвэрийг
 * удирдана. Хоёр файл зөрчилдөхгүйн тулд:
 *
 *   · Шийдвэр нь зөвхөн `human-review-surface`-аас бичигдэнэ (A / E / R).
 *   · AI/precheck нь зөвхөн `content/mn/precheck.json`-д санал бичнэ —
 *     шийдвэрийн файлд ХЭЗЭЭ Ч хүрэхгүй.
 *   · `contentHash` нь ЯПОН бичээс + уншлага + MN утга + жишээ өгүүлбэрээс
 *     бодогдоно; эх контент өөрчлөгдвөл хуучин зөвшөөрөл автоматаар `stale`
 *     болно.
 *
 * Модуль нь Node-д зориулсан (fs/crypto) — React тал үүнийг шууд импортлохгүй,
 * dev middleware-ээр дамжуулна.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { normalizeGloss, primaryGloss } from "./mn-review.mjs";

export const DECISION_VERSION = 1;
export const DECISION_STATUSES = ["approved", "edited", "rejected"];
export const ITEM_STATUSES = ["approved", "edited", "rejected", "pending", "stale"];
export const REJECT_REASONS = [
  "орчуулга буруу",
  "жишээ муу",
  "түвшин зөрүүтэй",
  "бусдын саналтай зөрчилдөж байна",
];
export const DECISIONS_FILE = "content/mn/golden-decisions.json";
export const GOLDEN_FILE = "content/mn/golden-set.json";
export const PRECHECK_FILE = "content/mn/precheck.json";
export const HISTORY_LIMIT = 50;
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];

const stripFurigana = (text) => String(text ?? "").replace(/\{([^|{}]+)\|([^}]+)\}/g, "$1");
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isIsoDate = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
const isHash = (value) => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);

/** Live vocab мөр → хяналтын зүйл (golden set-тэй ижил хэлбэр). */
export function vocabToItem(vocab) {
  return {
    id: vocab.id,
    kind: "vocab",
    w: vocab.w,
    r: vocab.r,
    lvl: vocab.lvl,
    en: vocab.en ?? [],
    currentMn: primaryGloss(vocab),
    examples: (vocab.ex ?? []).map((ex) => ({
      ja: stripFurigana(ex.ja ?? ""),
      mn: ex.mn ? stripFurigana(ex.mn) : null,
    })),
  };
}

/**
 * Детерминистик агуулгын хэш.
 * Зөвхөн хүний харж байгаа зүйлс: бичээс, уншлага, MN утга, жишээ (JA+MN), түвшин.
 * Талбарын дараалал, илүүдэл зай, фуригана markup нь хэшид нөлөөлөхгүй.
 */
export function canonicalPayload(item) {
  const examples = (item?.examples ?? []).map((ex) => [
    normalizeGloss(stripFurigana(ex?.ja ?? "")),
    normalizeGloss(ex?.mn ? stripFurigana(ex.mn) : ""),
  ]);
  return JSON.stringify({
    v: 1,
    kind: item?.kind ?? "vocab",
    level: item?.lvl ?? item?.level ?? "",
    term: normalizeGloss(item?.w ?? item?.term ?? ""),
    reading: normalizeGloss(item?.r ?? item?.reading ?? ""),
    mn: normalizeGloss(item?.currentMn ?? item?.mn ?? ""),
    examples,
  });
}

export function contentHash(item) {
  return createHash("sha256").update(canonicalPayload(item), "utf8").digest("hex");
}

/** `public/data/vocab/*.json` — Golden Slice-ийн эх сурвалж. */
export function loadLiveVocab(root) {
  const byId = new Map();
  for (const level of LEVELS) {
    const file = path.join(root, "public/data/vocab", `${level.toLowerCase()}.json`);
    const rows = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const v of rows) byId.set(v.id, vocabToItem(v));
  }
  return byId;
}

export function readGolden(root = ".") {
  const file = path.resolve(root, GOLDEN_FILE);
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!isPlainObject(parsed) || !Array.isArray(parsed.items)) {
    throw new Error(`${GOLDEN_FILE}: items массивтай байх ёстой`);
  }
  const seen = new Set();
  for (const item of parsed.items) {
    if (!item?.id || typeof item.id !== "string") throw new Error(`${GOLDEN_FILE}: idгүй зүйл`);
    if (seen.has(item.id)) throw new Error(`${GOLDEN_FILE}: давхардсан id ${item.id}`);
    seen.add(item.id);
  }
  return parsed;
}

export function emptyDecisions() {
  return { version: DECISION_VERSION, updatedAt: null, decisions: {}, history: [] };
}

export function parseDecisions(text, label = DECISIONS_FILE) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${label}: хүчинтэй JSON биш (${error.message})`);
  }
  if (!isPlainObject(parsed)) throw new Error(`${label}: root object байх ёстой`);
  if (parsed.version !== DECISION_VERSION) {
    throw new Error(`${label}: version ${DECISION_VERSION} байх ёстой`);
  }
  if (!isPlainObject(parsed.decisions)) throw new Error(`${label}: decisions object байх ёстой`);
  for (const [id, decision] of Object.entries(parsed.decisions)) {
    const where = `${label}: decisions.${id}`;
    if (!isPlainObject(decision)) throw new Error(`${where}: object байх ёстой`);
    if (!DECISION_STATUSES.includes(decision.status)) {
      throw new Error(`${where}.status: ${DECISION_STATUSES.join("|")} байх ёстой`);
    }
    if (!isHash(decision.contentHash)) throw new Error(`${where}.contentHash: 64 hex байх ёстой`);
    if (!isIsoDate(decision.decidedAt)) throw new Error(`${where}.decidedAt: ISO огноо биш`);
    if (decision.status === "edited") {
      if (typeof decision.mn !== "string" || !decision.mn.trim()) {
        throw new Error(`${where}.mn: edited шийдвэрт заавал бичнэ`);
      }
    } else if (decision.mn != null && typeof decision.mn !== "string") {
      throw new Error(`${where}.mn: string эсвэл null байх ёстой`);
    }
    if (decision.status === "rejected" && decision.reason != null && typeof decision.reason !== "string") {
      throw new Error(`${where}.reason: string байх ёстой`);
    }
    if (decision.source !== "human-review-surface") {
      throw new Error(`${where}.source: зөвхөн human-review-surface`);
    }
  }
  return {
    version: DECISION_VERSION,
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    decisions: parsed.decisions,
    history: Array.isArray(parsed.history) ? parsed.history.slice(-HISTORY_LIMIT) : [],
  };
}

export function loadDecisions(root = ".") {
  const file = path.resolve(root, DECISIONS_FILE);
  if (!fs.existsSync(file)) return emptyDecisions();
  return parseDecisions(fs.readFileSync(file, "utf8"));
}

/** Детерминистик, тогтвортой дараалалтай JSON. */
export function serializeDecisions(store) {
  const decisions = Object.fromEntries(
    Object.entries(store?.decisions ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  );
  const history = (store?.history ?? []).slice(-HISTORY_LIMIT);
  return `${JSON.stringify({ version: DECISION_VERSION, updatedAt: store?.updatedAt ?? null, decisions, history }, null, 2)}\n`;
}

export function writeDecisions(root, store) {
  const file = path.resolve(root, DECISIONS_FILE);
  const text = serializeDecisions(store);
  parseDecisions(text);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, file);
  return file;
}

/**
 * Шийдвэрийн хүчинтэй байдал. `item` нь LIVE контент (hash нь одоогийн эхээс).
 * `item` байхгүй (эх сурвалжаас уссан) бол ч `stale`.
 */
export function reviewStatus(id, item, decisions) {
  const decision = id ? decisions?.decisions?.[id] : undefined;
  if (!decision) return { status: "pending", decision: null };
  if (!item) return { status: "stale", decision, reason: "эх контент олдсонгүй" };
  if (decision.contentHash !== contentHash(item)) {
    return { status: "stale", decision, reason: "контент өөрчлөгдсөн" };
  }
  return { status: decision.status, decision };
}

export function itemStatus(item, decisions) {
  return reviewStatus(item?.id ?? "", item, decisions);
}

/**
 * Шийдвэр бичих — зөвхөн хүний үйлдэл. `mn` нь edited үед заавал.
 * Буцаах утга нь ШИНЭ store (mutation хийхгүй).
 */
export function setDecision(store, item, input, at = new Date().toISOString()) {
  if (!item?.id) throw new Error("setDecision: item.id шаардлагатай");
  const status = input?.status;
  if (!DECISION_STATUSES.includes(status)) {
    throw new Error(`setDecision: status ${DECISION_STATUSES.join("|")} байх ёстой`);
  }
  const mn = status === "edited"
    ? normalizeGloss(input.mn)
    : status === "approved" ? normalizeGloss(item.currentMn) : null;
  if (status === "edited" && !mn) throw new Error("setDecision: edited утга хоосон байна");
  if (status === "rejected" && input?.reason && !REJECT_REASONS.includes(input.reason)) {
    throw new Error(`setDecision: reason ${REJECT_REASONS.join("|")} байх ёстой`);
  }
  const decision = {
    status,
    mn,
    reason: status === "rejected" ? (input.reason ?? null) : null,
    note: typeof input.note === "string" && input.note.trim() ? input.note.trim() : null,
    contentHash: contentHash(item),
    decidedAt: at,
    source: "human-review-surface",
  };
  const before = store?.decisions?.[item.id] ?? null;
  return {
    version: DECISION_VERSION,
    updatedAt: at,
    decisions: { ...(store?.decisions ?? {}), [item.id]: decision },
    history: [...(store?.history ?? []), { id: item.id, at, before, after: decision }].slice(-HISTORY_LIMIT),
  };
}

/** Сүүлийн шийдвэрийг буцаана (U). */
export function undoLastDecision(store, at = new Date().toISOString()) {
  const history = [...(store?.history ?? [])];
  const last = history.pop();
  if (!last) return { store, undone: null };
  const decisions = { ...(store?.decisions ?? {}) };
  if (last.before) decisions[last.id] = last.before;
  else delete decisions[last.id];
  return {
    store: { version: DECISION_VERSION, updatedAt: at, decisions, history },
    undone: { id: last.id, restored: last.before ?? null },
  };
}

/** Прогресс + TTS гарцын шалгалт. */
export function reviewSummary(golden, liveById, decisions) {
  const counts = { approved: 0, edited: 0, rejected: 0, pending: 0, stale: 0 };
  const byLevel = {};
  const staleIds = [];
  for (const entry of golden.items) {
    const live = liveById.get(entry.id) ?? null;
    const { status } = reviewStatus(entry.id, live, decisions);
    counts[status] += 1;
    const lvl = live?.lvl ?? entry.lvl ?? "?";
    byLevel[lvl] ??= { approved: 0, edited: 0, rejected: 0, pending: 0, stale: 0, total: 0 };
    byLevel[lvl][status] += 1;
    byLevel[lvl].total += 1;
    if (status === "stale") staleIds.push(entry.id);
  }
  const total = golden.items.length;
  const valid = counts.approved + counts.edited;
  const reviewed = valid + counts.rejected;
  return {
    total,
    ...counts,
    reviewed,
    valid,
    remainingForApproval: total - valid,
    unreviewed: total - reviewed,
    staleIds,
    byLevel,
    readyForTts: total > 0 && valid === total,
  };
}

export { LEVELS, stripFurigana };
