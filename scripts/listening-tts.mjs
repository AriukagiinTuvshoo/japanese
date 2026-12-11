#!/usr/bin/env node
/**
 * TTS СОНСГОЛЫН ХИЧЭЭЛ — ГЕНЕРАТОР БА PHASE 2 GATE.
 * ------------------------------------------------------------------
 * `content/tts/listening-lessons.json` (хүний бичсэн эх) →
 * `public/data/listening/lessons.json` (апп-ын уншдаг, gate-тэй).
 *
 * Хичээл бүрийн `vocabRefs` нь Golden Set-ийн үгс. Хичээл нь:
 *   · `verified` — бүх ref нь Phase 2-ын ХҮНИЙ approved/edited шийдвэртэй
 *     (content_hash таарсан) БӨГӨӨД `READY_FOR_TTS: YES`;
 *   · `ready`   — бүх ref батлагдсан, гэхдээ Golden Set бүрэн биш;
 *   · `demo`    — дор хаяж нэг ref батлагдаагүй.
 * Энэ скрипт хэзээ ч шийдвэр бичихгүй — зөвхөн уншиж, төлөв тооцно.
 *
 * Ашиглах:
 *   npm run listening:build   # файл үүсгэх (prebuild-д автоматаар)
 *   npm run listening:check   # зөвхөн шалгах (бичихгүй)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadDecisions, loadLiveVocab, readGolden, reviewStatus, reviewSummary,
} from "./lib/golden-review.mjs";
import { ttsPlainText } from "./lib/listening-tts-text.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = "content/tts/listening-lessons.json";
const OUT = "public/data/listening/lessons.json";
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const checkOnly = process.argv.includes("--check");

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function sourceLessons() {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(path.join(ROOT, SOURCE), "utf8"));
  } catch (error) {
    fail(`${SOURCE} уншиж чадсангүй: ${error.message}`);
  }
  const lessons = Array.isArray(raw) ? raw : raw?.lessons;
  if (!Array.isArray(lessons) || lessons.length === 0) fail(`${SOURCE}: lessons массив хоосон`);
  return lessons;
}

/** Schema алдаа — src/lib/ttsLesson.ts-тэй ижил дүрэм (Node тал). */
function validate(raw, index) {
  const errors = [];
  const where = `lessons[${index}]`;
  if (!raw || typeof raw !== "object") return [`${where}: object биш`];
  if (typeof raw.id !== "string" || !/^listen-[a-z0-9-]+$/.test(raw.id)) errors.push(`${where}.id: listen-… хэлбэр`);
  if (!LEVELS.includes(raw.level)) errors.push(`${where}.level: N5–N1`);
  for (const key of ["titleJp", "titleMn", "topic"]) {
    if (typeof raw[key] !== "string" || !raw[key].trim()) errors.push(`${where}.${key}: хоосон`);
  }
  if (!(typeof raw.minutes === "number" && raw.minutes > 0)) errors.push(`${where}.minutes: эерэг тоо`);
  const lines = Array.isArray(raw.lines) ? raw.lines : [];
  if (lines.length < 2 || lines.length > 12) errors.push(`${where}.lines: 2–12 мөр`);
  lines.forEach((line, i) => {
    if (!line || typeof line.jp !== "string" || !line.jp.trim()) errors.push(`${where}.lines[${i}].jp`);
    if (!line || typeof line.mn !== "string" || !line.mn.trim()) errors.push(`${where}.lines[${i}].mn`);
  });
  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  if (questions.length < 2 || questions.length > 3) errors.push(`${where}.questions: 2–3`);
  questions.forEach((q, i) => {
    if (!q || typeof q.q !== "string" || !q.q.trim()) errors.push(`${where}.questions[${i}].q`);
    if (!Array.isArray(q?.opts) || q.opts.length !== 3 || q.opts.some((o) => typeof o !== "string" || !o.trim())) {
      errors.push(`${where}.questions[${i}].opts: яг 3`);
    }
    if (typeof q?.a !== "number" || q.a < 0 || q.a >= (q?.opts?.length ?? 0)) errors.push(`${where}.questions[${i}].a`);
    if (typeof q?.why !== "string" || !q.why.trim()) errors.push(`${where}.questions[${i}].why`);
  });
  const refs = Array.isArray(raw.vocabRefs) ? raw.vocabRefs : [];
  if (refs.length < 1) errors.push(`${where}.vocabRefs: дор хаяж 1`);
  if (refs.some((r) => typeof r !== "string" || !r.trim())) errors.push(`${where}.vocabRefs: string id`);
  if (new Set(refs).size !== refs.length) errors.push(`${where}.vocabRefs: давхардсан`);
  return errors;
}

function estimateDuration(lines) {
  const seconds = lines.reduce((a, line) => a + Math.max(3, ttsPlainText(line.jp).length / 5.5) + 1.2, 0);
  return Math.max(10, Math.round(seconds));
}

function audioSrcFor(lessonId, index) {
  const rel = `audio/listening/${lessonId}/${String(index + 1).padStart(2, "0")}.mp3`;
  return fs.existsSync(path.join(ROOT, "public", rel)) ? `/${rel}` : null;
}

const raw = sourceLessons();
const golden = readGolden(ROOT);
const live = loadLiveVocab(ROOT);
const decisions = loadDecisions(ROOT);
const summary = reviewSummary(golden, live, decisions);
const goldenIds = new Set(golden.items.map((i) => i.id));

const errors = [];
const seen = new Set();
raw.forEach((lesson, i) => {
  errors.push(...validate(lesson, i));
  if (lesson?.id) {
    if (seen.has(lesson.id)) errors.push(`lessons[${i}].id: давхардсан ${lesson.id}`);
    seen.add(lesson.id);
  }
});
if (errors.length) {
  for (const e of errors) console.error(`✗ ${e}`);
  fail(`${errors.length} schema алдаа — ${SOURCE} зассан уу`);
}

let skippedRefs = 0;
const lessons = raw.map((lesson) => {
  const vocab = lesson.vocabRefs.map((id) => {
    const item = live.get(id);
    if (!item) { errors.push(`${lesson.id}: vocabRef ${id} эх контентод байхгүй`); return null; }
    if (!goldenIds.has(id)) errors.push(`${lesson.id}: vocabRef ${id} Golden Set-д байхгүй — gate хийх боломжгүй`);
    const status = reviewStatus(id, item, decisions).status;
    const approved = status === "approved" || status === "edited";
    if (!approved) skippedRefs += 1;
    return { id, w: item.w, r: item.r, lvl: item.lvl, mn: item.currentMn, approved };
  }).filter(Boolean);
  const approved = vocab.filter((v) => v.approved).length;
  const allApproved = vocab.length > 0 && approved === vocab.length;
  const lessonStatus = allApproved ? (summary.readyForTts ? "verified" : "ready") : "demo";
  return {
    id: lesson.id,
    level: lesson.level,
    titleJp: lesson.titleJp,
    titleMn: lesson.titleMn,
    topic: lesson.topic,
    minutes: lesson.minutes,
    durationSec: estimateDuration(lesson.lines),
    audioSrc: null,
    lines: lesson.lines.map((line, i) => ({
      jp: line.jp,
      mn: line.mn,
      furigana: line.jp,
      /** Урьдчилан үүсгэсэн MP3 болон хөтчийн TTS-д өгөх цэвэр текст. */
      ttsText: ttsPlainText(line.jp),
      audioSrc: audioSrcFor(lesson.id, i),
    })),
    questions: lesson.questions.map((q) => ({
      q: q.q,
      mn: q.mn ?? null,
      opts: q.opts,
      a: q.a,
      why: q.why ?? null,
    })),
    vocab,
    reviewStatus: lessonStatus,
    gate: { refs: vocab.length, approved },
  };
});

if (errors.length) {
  for (const e of errors) console.error(`✗ ${e}`);
  fail(`${errors.length} холбоос алдаа`);
}

const library = {
  version: 1,
  generatedFrom: `${SOURCE}@${lessons.length}`,
  gate: {
    readyForTts: summary.readyForTts,
    approved: summary.valid,
    total: summary.total,
  },
  counts: {
    lessons: lessons.length,
    verified: lessons.filter((l) => l.reviewStatus === "verified").length,
    demo: lessons.filter((l) => l.reviewStatus !== "verified").length,
  },
  lessons,
};

if (checkOnly) {
  console.log(`✓ schema OK — ${lessons.length} хичээл, vocabRef ${lessons.reduce((a, l) => a + l.vocab.length, 0)}`);
  console.log(`  gate: READY_FOR_TTS ${summary.readyForTts ? "YES" : "NO"} (${summary.valid}/${summary.total})`);
  process.exit(0);
}

const outFile = path.join(ROOT, OUT);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(library, null, 2)}\n`, "utf8");

console.log(`✓ ${OUT} — ${lessons.length} хичээл`);
console.log(`  verified ${library.counts.verified} · ready/demo ${library.counts.demo} · батлагдаагүй ref ${skippedRefs}`);
console.log(`  READY_FOR_TTS: ${summary.readyForTts ? "YES" : "NO"} (${summary.valid}/${summary.total} Golden Set)`);
for (const l of lessons) {
  console.log(`   · ${l.level} ${l.id} — ${l.reviewStatus} (${l.gate.approved}/${l.gate.refs} үг)`);
}
if (!summary.readyForTts) {
  console.log("  → Хүний хяналт дуустал хичээлүүд «Загвар» төлөвтэй, TTS-д баталгаажсан гэж тэмдэглэгдэхгүй.");
}
