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
import { runReviewSession, selfTest } from "./lib/review-tui.mjs";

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
/** `{漢字|かんじ}` markup-гүй цэвэр текст. */
const stripFurigana = (t) => String(t ?? "").replace(/\{([^|{}]+)\|([^}]+)\}/g, "$1");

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

  if (command === "review") {
    /* Интерактив гадаргуу: нэг дэлгэцэд нэг үг, шийдвэр шууд reviews.json руу.
       `packet` нь уншихад, `review` нь шийдэхэд зориулагдсан. */
    if (flags["self-test"]) {
      selfTest();
      console.log("OK: review TUI self-test (renderCard, өргөн, агуулга)");
      return;
    }
    const level = flags.level == null ? undefined : String(flags.level).toUpperCase();
    if (level && !LEVELS.includes(level)) throw new Error(`--level N1..N5 байх ёстой (өгсөн: ${flags.level})`);
    const limit = Math.max(1, Number(flags.limit ?? 20));

    /* Нэг үгэнд хэд хэдэн өөр монгол утга байвал хянагчид урьдчилан анхааруулна. */
    const glossesByWord = new Map();
    for (const v of vocab) {
      const key = `${v.w}|${v.r}`;
      const set = glossesByWord.get(key) ?? new Set();
      set.add(primaryGloss(v));
      glossesByWord.set(key, set);
    }

    const queue = vocab
      .filter((v) => !level || v.lvl === level)
      .map((v) => ({ v, status: reviewStatus(records[v.id], primaryGloss(v)) }))
      .filter((r) => ["unreviewed", "draft", "auto", "pending", "stale"].includes(r.status))
      .sort((a, b) => a.v.id.localeCompare(b.v.id))
      .slice(0, limit)
      .map(({ v }) => ({
        id: v.id,
        word: v.w,
        reading: v.r,
        level: v.lvl,
        pos: v.type ?? v.pos ?? "",
        english: v.en ?? [],
        candidate: primaryGloss(v),
        examples: (v.ex ?? []).slice(0, 2).map((e) => ({
          ja: stripFurigana(e.ja),
          mn: e.mn ? stripFurigana(e.mn) : "",
        })),
        conflicts: Math.max(0, (glossesByWord.get(`${v.w}|${v.r}`)?.size ?? 1) - 1),
      }));

    const decide = async (id, { status, value }) => {
      const v = vocabById.get(id);
      if (!v) throw new Error(`vocab ID олдсонгүй: ${id}`);
      const current = primaryGloss(v);
      const reviewedGloss = status === "reviewed" ? (value?.trim() || current) : null;
      if (status === "reviewed" && !reviewedGloss) throw new Error("reviewed утга хоосон байна");
      const record = {
        status,
        word: v.w,
        reading: v.r,
        english: v.en,
        candidateGloss: current,
        candidateHash: glossHash(current),
        reviewedGloss,
        reviewedHash: reviewedGloss == null ? null : glossHash(reviewedGloss),
        source: "manual-review",
        reviewedAt: new Date().toISOString(),
      };
      writeStore({ version: 1, records: { ...records, [id]: record } });
      records[id] = record;
    };

    const stats = await runReviewSession({ queue, decide });
    console.log(`\n✓ дууслаа — зөв ${stats.accepted} (зассан ${stats.edited}) · татгалзсан ${stats.rejected} · алгассан ${stats.skipped}`);
    console.log("  Дараагийн алхам: npm run data:review:validate");
    return;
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

  if (command === "packet") {
    /* Хянагчид зориулсан нэг багц: үг + англи + одоогийн монгол + жишээ.
       Зорилго: хяналтыг «файл ухах» биш «унших» ажил болгох. */
    const level = flags.level ?? "N5";
    const limit = Math.max(1, Number(flags.limit ?? 40));
    const rows = vocab
      .filter((v) => v.lvl === level)
      .map((v) => ({ v, status: reviewStatus(records[v.id], primaryGloss(v)) }))
      .filter((r) => r.status !== "reviewed" && r.status !== "rejected")
      .sort((a, b) => a.v.w.localeCompare(b.v.w, "ja"))
      .slice(0, limit);
    const lines = [
      `# MN хяналтын багц — ${level} (${rows.length} зүйл)`,
      "",
      `Огноо: ${new Date().toISOString().slice(0, 10)} · эх сурвалж: \`public/data/vocab/${level.toLowerCase()}.json\``,
      "",
      "Шийдвэр бүрийг CLI-ээр бичнэ (гараар засахгүй):",
      "",
      "```bash",
      "node scripts/review-mn.mjs set <id> --status reviewed --value \"зөв монгол утга\"",
      "node scripts/review-mn.mjs set <id> --status rejected",
      "```",
      "",
      "| # | үг | уншлага | англи | одоогийн MN | id |",
      "|---|---|---|---|---|---|",
      ...rows.map(({ v }, i) => `| ${i + 1} | ${v.w} | ${v.r} | ${(v.en ?? []).join("; ") || "—"} | ${primaryGloss(v)} | \`${v.id}\` |`),
      "",
      "## Жишээ өгүүлбэр",
      "",
    ];
    for (const { v } of rows) {
      const ex = (v.ex ?? []).slice(0, 2);
      if (!ex.length) continue;
      lines.push(`**${v.w}** (\`${v.id}\`)`);
      for (const e of ex) {
        lines.push(`- ${stripFurigana(e.ja)}`, `  - MN: ${e.mn ?? "—"}`, `  - EN: ${e.en ?? "—"}`);
      }
      lines.push("");
    }
    const text = lines.join("\n");
    if (flags.out) {
      fs.writeFileSync(path.resolve(flags.out), text, "utf8");
      console.log(`✓ ${rows.length} зүйл → ${flags.out}`);
    } else {
      console.log(text);
    }
    return;
  }

  if (command === "golden") {
    /* Алдааны түвшинг тоогоор хэмжих жишиг багц. Хүн бөглөнө:
       verdict: "ok" | "wrong" (+ note). Детерминистик, давтагдахуйц. */
    const file = path.resolve(flags.file ?? path.join(ROOT, "content/mn/golden-set.json"));
    const size = Math.max(10, Number(flags.size ?? 200));
    if (fs.existsSync(file) && !flags.force) {
      console.log(`⚠ ${file} байна — дахин үүсгэхийн тулд --force`);
      return;
    }
    const byLevel = new Map(LEVELS.map((l) => [l, []]));
    for (const v of vocab) if (byLevel.has(v.lvl)) byLevel.get(v.lvl).push(v);
    const perLevel = Math.max(1, Math.floor(size / LEVELS.length));
    const pick = (list) => {
      /* id-ээр тогтвортой эрэмбэлж, тэнцүү алхмаар сорьно. */
      const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id));
      const step = Math.max(1, Math.floor(sorted.length / perLevel));
      const out = [];
      for (let i = 0; i < sorted.length && out.length < perLevel; i += step) out.push(sorted[i]);
      return out;
    };
    const items = [];
    for (const lv of LEVELS) {
      for (const v of pick(byLevel.get(lv))) {
        items.push({
          id: v.id,
          w: v.w,
          r: v.r,
          lvl: v.lvl,
          en: v.en ?? [],
          currentMn: primaryGloss(v),
          examples: (v.ex ?? []).slice(0, 1).map((e) => ({ ja: stripFurigana(e.ja), mn: e.mn ?? null })),
          verdict: null,
          note: null,
        });
      }
    }
    fs.writeFileSync(
      file,
      `${JSON.stringify({ version: 1, size: items.length, createdAt: new Date().toISOString(), items }, null, 2)}\n`,
      "utf8",
    );
    console.log(`✓ ${items.length} зүйл (${LEVELS.length} түвшин) → ${path.relative(ROOT, file)}`);
    console.log("  Дараагийн алхам: verdict-ийг \"ok\" эсвэл \"wrong\" болгож бөглөөд `golden-check`.");
    return;
  }

  if (command === "golden-check") {
    const file = path.resolve(flags.file ?? path.join(ROOT, "content/mn/golden-set.json"));
    if (!fs.existsSync(file)) throw new Error(`golden set олдсонгүй: ${file}`);
    const set = JSON.parse(fs.readFileSync(file, "utf8"));
    const filled = set.items.filter((i) => i.verdict === "ok" || i.verdict === "wrong");
    const wrong = filled.filter((i) => i.verdict === "wrong");
    console.log(`golden set: ${set.items.length} зүйл · бөглөсөн ${filled.length} · буруу ${wrong.length}`);
    if (filled.length) {
      const acc = ((filled.length - wrong.length) / filled.length) * 100;
      console.log(`нарийвчлал: ${acc.toFixed(1)}% (${filled.length - wrong.length}/${filled.length})`);
      const byLevel = {};
      for (const i of filled) {
        byLevel[i.lvl] ??= { ok: 0, wrong: 0 };
        byLevel[i.lvl][i.verdict] += 1;
      }
      console.log(`түвшнээр: ${Object.entries(byLevel).map(([l, c]) => `${l} ${c.ok}/${c.ok + c.wrong}`).join(" · ")}`);
    }
    if (flags.strict && filled.length < set.items.length) {
      console.log("FAIL: бүх зүйл бөглөгдөөгүй");
      process.exitCode = 1;
    }
    return;
  }

  console.log(`Ашиглах:
  node scripts/review-mn.mjs list [--status reviewed] [--level N2] [--limit 50] [--json]
  node scripts/review-mn.mjs queue [--limit 50]
  node scripts/review-mn.mjs show <vocabId>
  node scripts/review-mn.mjs set <vocabId> --status reviewed [--value "..."] --source "manual"
  node scripts/review-mn.mjs validate
  node scripts/review-mn.mjs review [--level N5] [--limit 20]
  node scripts/review-mn.mjs check
  node scripts/review-mn.mjs packet --level N5 --limit 40 [--out content/mn/REVIEW_PACKET-N5.md]
  node scripts/review-mn.mjs golden [--size 200] [--force]
  node scripts/review-mn.mjs golden-check [--strict]`);
}

main().catch((error) => {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
});
