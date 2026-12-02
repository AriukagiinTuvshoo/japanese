/**
 * Mongolian translation review store.
 *
 * Review records are keyed by stable vocab ID. A reviewed value is only
 * valid while the candidate gloss hash and the reviewed gloss hash match.
 * Any content edit therefore invalidates the previous review automatically.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { findDuplicateJsonKeys, PipelineInputError } from "./data-pipeline.mjs";

export const REVIEW_STATUSES = ["draft", "auto", "reviewed", "rejected"];
export const REVIEW_VERSION = 1;

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = (value) => typeof value === "string" && value.trim() !== "";
const isHash = (value) => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
const isIsoDate = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

/** Normalize before hashing so trailing whitespace alone does not stale a review. */
export function normalizeGloss(value) {
  return typeof value === "string" ? value.normalize("NFC").trim() : "";
}

export function glossHash(value) {
  return createHash("sha256").update(normalizeGloss(value)).digest("hex");
}

export function primaryGloss(vocab) {
  return vocab?.mn?.[0] ?? vocab?.en?.[0] ?? "";
}

/** Deterministic on-disk representation: stable ID order, two-space JSON. */
export function serializeReviewStore(store) {
  const records = Object.fromEntries(
    Object.entries(store?.records ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  );
  return `${JSON.stringify({ version: REVIEW_VERSION, records }, null, 2)}\n`;
}

function assertString(value, label) {
  if (!nonEmpty(value)) throw new PipelineInputError(`${label}: хоосон бус string байх ёстой`);
}

/**
 * Validate the review store independently of the corpus.
 * The caller still needs `validateReviewStore` for stable-ID and stale checks.
 */
export function parseReviewStore(text, label = "content/mn/reviews.json") {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new PipelineInputError(`${label}: хүчинтэй JSON биш (${error.message})`);
  }

  const duplicateKeys = findDuplicateJsonKeys(text);
  if (duplicateKeys.length) {
    throw new PipelineInputError(`${label}: давхардсан review key: ${duplicateKeys.join(", ")}`);
  }
  if (!isPlainObject(parsed)) throw new PipelineInputError(`${label}: root object байх ёстой`);
  if (parsed.version !== REVIEW_VERSION) {
    throw new PipelineInputError(`${label}: version ${REVIEW_VERSION} байх ёстой`);
  }
  if (!isPlainObject(parsed.records)) {
    throw new PipelineInputError(`${label}: records object байх ёстой`);
  }

  for (const [id, record] of Object.entries(parsed.records)) {
    const where = `${label}: records.${id}`;
    assertString(id, `${where}: stable ID`);
    if (/^\d{1,4}$/.test(id)) {
      throw new PipelineInputError(`${where}: index-based key байж болохгүй — stable vocab ID шаардлагатай`);
    }
    if (!isPlainObject(record)) throw new PipelineInputError(`${where}: object байх ёстой`);
    if (!REVIEW_STATUSES.includes(record.status)) {
      throw new PipelineInputError(`${where}.status: ${REVIEW_STATUSES.join("|")} байх ёстой`);
    }
    assertString(record.word, `${where}.word`);
    assertString(record.reading, `${where}.reading`);
    if (!Array.isArray(record.english) || !record.english.length || !record.english.every(nonEmpty)) {
      throw new PipelineInputError(`${where}.english: хоосон бус string[] байх ёстой`);
    }
    assertString(record.candidateGloss, `${where}.candidateGloss`);
    if (!isHash(record.candidateHash)) throw new PipelineInputError(`${where}.candidateHash: 64 hex байх ёстой`);
    if (record.candidateHash !== glossHash(record.candidateGloss)) {
      throw new PipelineInputError(`${where}.candidateHash: candidateGloss-той тохирохгүй`);
    }
    assertString(record.source, `${where}.source`);
    if (!isIsoDate(record.reviewedAt)) throw new PipelineInputError(`${where}.reviewedAt: ISO огноо биш`);

    if (record.status === "reviewed") {
      assertString(record.reviewedGloss, `${where}.reviewedGloss`);
      if (!isHash(record.reviewedHash)) throw new PipelineInputError(`${where}.reviewedHash: 64 hex байх ёстой`);
      if (record.reviewedHash !== glossHash(record.reviewedGloss)) {
        throw new PipelineInputError(`${where}.reviewedHash: reviewedGloss-той тохирохгүй`);
      }
    } else if (record.reviewedGloss != null || record.reviewedHash != null) {
      throw new PipelineInputError(`${where}: reviewed биш record reviewedGloss/reviewedHash-тай байж болохгүй`);
    }
  }

  return parsed;
}

export async function loadReviewStore(file) {
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    throw new PipelineInputError(`content/mn/reviews.json уншиж чадсангүй: ${error.message}`);
  }
  return parseReviewStore(text, "content/mn/reviews.json");
}

/**
 * Return the review state of a current gloss.
 * `pending` means a reviewed correction exists but the build has not applied it.
 */
export function reviewStatus(record, currentGloss) {
  if (!record) return "unreviewed";
  const currentHash = glossHash(currentGloss);

  if (record.status === "reviewed") {
    if (currentHash === record.reviewedHash) return "reviewed";
    if (currentHash === record.candidateHash) return "pending";
    return "stale";
  }

  if (record.status === "rejected") {
    return currentHash === record.candidateHash ? "rejected" : "stale";
  }

  return record.status;
}

/**
 * Apply a reviewed correction only when the current candidate is exactly the
 * value that was reviewed. Returns null when there is nothing safe to apply.
 */
export function applyReviewedGloss(record, currentGloss) {
  if (!record || record.status !== "reviewed") return null;
  if (glossHash(currentGloss) !== record.candidateHash) return null;
  if (glossHash(record.reviewedGloss) !== record.reviewedHash) return null;
  return record.reviewedGloss;
}

/**
 * Check records against the generated corpus. Structural issues are errors;
 * stale values require a new review, and rejected values are reported for the
 * release gate to reject. The returned messages are suitable for validator logs.
 */
export function validateReviewStore(records, vocabById) {
  const issues = [];
  const statuses = { reviewed: 0, pending: 0, rejected: 0, stale: 0, draft: 0, auto: 0 };

  for (const [id, record] of Object.entries(records ?? {})) {
    const where = `review.${id}`;
    const vocab = vocabById.get(id);
    if (!vocab) {
      issues.push(`${where}: corpus-д байхгүй vocab ID`);
      continue;
    }
    if (record.word !== vocab.w) issues.push(`${where}: word "${record.word}" ≠ "${vocab.w}"`);
    if (record.reading !== vocab.r) issues.push(`${where}: reading "${record.reading}" ≠ "${vocab.r}"`);
    if (JSON.stringify(record.english) !== JSON.stringify(vocab.en)) {
      issues.push(`${where}: english өөрчлөгдсөн — review дахин хийх шаардлагатай`);
    }

    const current = primaryGloss(vocab);
    const currentHash = glossHash(current);
    if (currentHash !== record.candidateHash && currentHash !== record.reviewedHash) {
      statuses.stale += 1;
      issues.push(`${where}: candidate gloss өөрчлөгдсөн — review хүчингүй`);
      continue;
    }

    const status = reviewStatus(record, current);
    if (status === "reviewed") {
      statuses.reviewed += 1;
    } else if (status === "pending") {
      statuses.pending += 1;
      issues.push(`${where}: reviewed утга candidate-д apply хийгдээгүй`);
    } else if (status === "rejected") {
      statuses.rejected += 1;
    } else if (status === "stale") {
      statuses.stale += 1;
      issues.push(`${where}: candidate утга reviewed утгатай тохирохгүй — review хүчингүй`);
    } else {
      statuses[status] = (statuses[status] ?? 0) + 1;
    }
  }

  return { issues, statuses };
}

/** Build-time guard: do not silently use a review whose candidate is stale. */
export function assertReviewStore(records, vocabById) {
  const { issues } = validateReviewStore(records, vocabById);
  if (issues.length) {
    throw new PipelineInputError(`Review store шалгалт унасан:\n- ${issues.join("\n- ")}`);
  }
}
