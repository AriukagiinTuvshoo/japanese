#!/usr/bin/env node
/**
 * Stable-ID Mongolian review workflow.
 *
 * Commands:
 *   node scripts/review-mn.mjs list [--status reviewed] [--level N2] [--limit 50]
 *   node scripts/review-mn.mjs queue [--limit 50]
 *   node scripts/review-mn.mjs show <vocabId>
 *   node scripts/review-mn.mjs set <vocabId> --status reviewed [--value "..."] --source "manual"
 *   node scripts/review-mn.mjs validate
 *   node scripts/review-mn.mjs check
 *
 * `check` is the release gate: every kanji.w[].mn must resolve to a currently
 * valid `reviewed` record. A changed candidate value invalidates the review.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  glossHash,
  loadReviewStore,
  parseReviewStore,
  primaryGloss,
  serializeReviewStore,
  reviewStatus,
  validateReviewStore,
} from "./lib/mn-review.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const args = process.argv.slice(2);
const command = args[0] ?? "help";
const flags = {};
for (let i = 1; i < args.length; i += 1) {
  const arg = args[i];
  if (!arg.startsWith("--")) continue;
  const key = arg.slice(2);
  const next = args[i + 1];
  if (next && !next.startsWith("--")) {
    flags[key] = next;
    i += 1;
  } else {
    flags[key] = true;
  }
}

const dataDir = path.resolve(flags.data ?? process.env.DATA_DIR ?? path.join(ROOT, "public/data"));
const reviewsFile = path.resolve(
  flags.reviews ?? path.join(ROOT, "content/mn/reviews.json"),
);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

function loadVocabAndKanji() {
  const vocab = [];
  const kanji = [];
  for (const lv of LEVELS) {
    const lower = lv.toLowerCase();
    vocab.push(...readJson(path.join(dataDir, "vocab", `${lower}.json`)));
    kanji.push(...readJson(path.join(dataDir, "kanji", `${lower}.json`)));
  }
  return { vocab, kanji };
}

function writeStore(store) {
  const text = serializeReviewStore(store);
  parseReviewStore(text, reviewsFile);
  fs.writeFileSync(reviewsFile, text, "utf8");
}

function formatRecord(vocab, record) {
  const status = reviewStatus(record, primaryGloss(vocab));
  return {
    id: vocab.id,
    word: vocab.w,
    reading: vocab.r,
    level: vocab.lvl,
    status,
    mq: vocab.mq,
    currentGloss: primaryGloss(vocab),
    candidateGloss: record?.candidateGloss ?? null,
    reviewedGloss: record?.reviewedGloss ?? null,
    source: record?.source ?? null,
    reviewedAt: record?.reviewedAt ?? null,
  };
}

function printRows(rows) {
  for (const row of rows) {
    const gloss = row.reviewedGloss ?? row.currentGloss;
    console.log(
      `${row.status.padEnd(10)} ${row.id.padEnd(14)} ${row.level} ${row.word} (${row.reading}) — ${gloss}`,
    );
  }
}

async function main() {
  const { vocab, kanji } = loadVocabAndKanji();
  const vocabById = new Map(vocab.map((v) => [v.id, v]));
  const store = await loadReviewStore(reviewsFile).catch((error) => {
    if (command === "list" || command === "queue" || command === "status") return { version: 1, records: {} };
    throw error;
  });
  const records = store.records ?? {};
  const vocabByKey = new Map();
  for (const v of vocab) vocabByKey.set(`${v.w}|${v.r}|${v.lvl}`, v);
  const wByVocab = new Map();
  for (const k of kanji) {
    for (const w of k.w ?? []) {
      const key = `${w.w}|${w.r}|${w.lvl}`;
      wByVocab.set(key, (wByVocab.get(key) ?? 0) + 1);
    }
  }

  if (command === "list" || command === "queue") {
    let rows = vocab.map((v) => formatRecord(v, records[v.id]));
    if (command === "queue") {
      rows = rows.filter((r) => ["unreviewed", "draft", "auto", "pending", "stale"].includes(r.status));
    }
    if (flags.status) rows = rows.filter((r) => r.status === flags.status);
    if (flags.level) rows = rows.filter((r) => r.level === flags.level);
    rows.sort((a, b) => a.id.localeCompare(b.id));
    const limit = Math.max(0, Number(flags.limit ?? (command === "queue" ? 50 : 25)));
    if (flags.json) {
      console.log(JSON.stringify(rows.slice(0, limit), null, 2));
    } else {
      console.log(`rows: ${rows.length} (showing ${Math.min(limit, rows.length)})`);
      printRows(rows.slice(0, limit));
    }
    return;
  }

  if (command === "show") {
    const id = args[1];
    const v = vocabById.get(id);
    if (!v) throw new Error(`vocab ID олдсонгүй: ${id}`);
    const info = formatRecord(v, records[id]);
    info.wRows = [...wByVocab.entries()].filter(([key]) => {
      const [w, r, lvl] = key.split("|");
      return v.w === w && v.r === r && v.lvl === lvl;
    }).length;
    console.log(JSON.stringify(info, null, 2));
    return;
  }

  if (command === "set") {
    const id = args[1];
    const v = vocabById.get(id);
    if (!v) throw new Error(`vocab ID олдсонгүй: ${id}`);
    const status = flags.status;
    if (!["draft", "auto", "reviewed", "rejected"].includes(status)) {
      throw new Error("--status draft|auto|reviewed|rejected шаардлагатай");
    }
    const current = primaryGloss(v);
    const reviewedGloss = status === "reviewed" ? (flags.value ?? current) : null;
    if (status === "reviewed" && !reviewedGloss) throw new Error("reviewed утга хоосон байна");
    const source = flags.source ?? "manual-review";
    const record = {
      status,
      word: v.w,
      reading: v.r,
      english: v.en,
      candidateGloss: current,
      candidateHash: glossHash(current),
      reviewedGloss,
      reviewedHash: reviewedGloss == null ? null : glossHash(reviewedGloss),
      source,
      reviewedAt: new Date().toISOString(),
    };
    writeStore({ version: 1, records: { ...records, [id]: record } });
    console.log(JSON.stringify({ id, ...record }, null, 2));
    return;
  }

  if (command === "validate") {
    const result = validateReviewStore(records, vocabById);
    console.log(`review records: ${Object.keys(records).length}`);
    console.log(`statuses: ${JSON.stringify(result.statuses)}`);
    for (const issue of result.issues) console.log("  ERROR", issue);
    if (result.issues.length) {
      console.log(`FAIL: ${result.issues.length} review issue`);
      process.exitCode = 1;
    } else {
      console.log("OK: review store хүчинтэй");
    }
    return;
  }

  if (command === "check" || command === "status") {
    const result = validateReviewStore(records, vocabById);
    const counts = { reviewed: 0, unreviewed: 0, pending: 0, stale: 0, rejected: 0, draft: 0, auto: 0, missingVocab: 0 };
    for (const k of kanji) {
      for (const w of k.w ?? []) {
        const vocabRow = vocabByKey.get(`${w.w}|${w.r}|${w.lvl}`);
        if (!vocabRow) {
          counts.missingVocab += 1;
          continue;
        }
        const status = reviewStatus(records[vocabRow.id], primaryGloss(vocabRow));
        counts[status] = (counts[status] ?? 0) + 1;
      }
    }
    console.log(`review records: ${Object.keys(records).length}`);
    console.log(`w rows: ${kanji.reduce((n, k) => n + (k.w?.length ?? 0), 0)}`);
    console.log(`release status: ${JSON.stringify(counts)}`);
    for (const issue of result.issues) console.log("  ERROR", issue);
    if (command === "status") return;
    if (result.issues.length || counts.reviewed !== Object.values(counts).reduce((a, b) => a + b, 0) || counts.missingVocab) {
      console.log("FAIL: бүх w[].mn reviewed биш эсвэл review хүчингүй");
      process.exitCode = 1;
    } else {
      console.log("OK: бүх w[].mn reviewed");
    }
    return;
  }

  console.log(`Ашиглах:
  node scripts/review-mn.mjs list [--status reviewed] [--level N2] [--limit 50] [--json]
  node scripts/review-mn.mjs queue [--limit 50]
  node scripts/review-mn.mjs show <vocabId>
  node scripts/review-mn.mjs set <vocabId> --status reviewed [--value "..."] --source "manual"
  node scripts/review-mn.mjs validate
  node scripts/review-mn.mjs check`);
}

main().catch((error) => {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
});
