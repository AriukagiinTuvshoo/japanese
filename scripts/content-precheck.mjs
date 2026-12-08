#!/usr/bin/env node
/**
 * AI_PRECHECK — Golden Set-ийн хүний хяналтыг хурдасгах, ЭРХГҮЙ туслах.
 * ------------------------------------------------------------------
 * Энэ скрипт ХЭЗЭЭ Ч шийдвэр бичихгүй:
 *   · `content/mn/golden-decisions.json`-д хүрэхгүй.
 *   · `human_reviewed` тоолуурт нөлөөлөхгүй.
 *   · `content/mn/vocab.json`, `public/data` дээр бичихгүй.
 *
 * Зөвхөн `content/mn/precheck.json`-д `flags[]`, `suggested_mn`, `reason`-той
 * унших санал үүсгэнэ. Хүн `#/dev/review` дээр A/E/R дарж л шийдвэр тэмдэглэнэ.
 *
 * Ашиглах:
 *   npm run content:precheck           # файл бичих
 *   npm run content:precheck -- --stdout
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { contentHash, loadLiveVocab, readGolden, PRECHECK_FILE } from "./lib/golden-review.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LATIN_RUN = /[A-Za-z]{2,}/;
const CYRILLIC = /[А-Яа-яЁёӨөҮү]/;
const KANJI = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const KANA = /^[\u3041-\u309f\u30a0-\u30ffー・〜\s]+$/;
const HOMOGLYPH = /[А-Яа-яЁёӨөҮү][A-Za-z]|[A-Za-z][А-Яа-яЁёӨөҮү]/;
const VERB_END = /(х|ах|эх|ох|өх|уу|үү|на|нэ|но|нө|лаа|лээ|лоо|лөө|сан|сэн|сон|сөн)$/u;
const POLITE_JP = /(です|ます|ください|でしょう|ません)/;
const CASUAL_MN = /(^|[\s,.;])чи([\s,.;]|$)/iu;
const MECHANICAL_SUGGESTION = (mn) => mn.replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();

const flag = (code, severity, reason) => ({ code, severity, reason });

/**
 * Нэг зүйлийн heuristic шалгалт. Цэвэр функц — тестээр шалгана.
 * `item` нь LIVE контент (examples нь бүтэн жагсаалт).
 */
export function precheckItem(item) {
  const flags = [];
  const mn = String(item.currentMn ?? "").trim();
  const word = String(item.w ?? "");
  const reading = String(item.r ?? "");
  const examples = item.examples ?? [];

  if (!mn) flags.push(flag("empty_mn", "high", "Монгол утга хоосон."));

  if (LATIN_RUN.test(mn)) {
    flags.push(flag("latin_leak", "high", "Монгол утгад латин үсэг орсон — орчуулагдаагүй эсвэл гарын алдаа."));
  }
  if (HOMOGLYPH.test(mn)) {
    flags.push(flag("homoglyph", "high", "Кирилл үгийн дунд латин үсэг (жишээ: нурааx) — гарын алдаа."));
  }

  if (!reading || KANJI.test(reading)) {
    flags.push(flag("reading_mismatch", "high", "Уншлага хоосон эсвэл кана биш."));
  } else if (KANJI.test(word) && !KANA.test(reading.replace(/[・〜]/g, ""))) {
    flags.push(flag("reading_mismatch", "medium", "Ханзтай бичээсийн уншлага кана биш байна."));
  }

  if (examples.some((ex) => ex?.ja && !ex?.mn)) {
    flags.push(flag("example_missing_mn", "medium", "Жишээ өгүүлбэрийн монгол орчуулга дутуу."));
  }
  if (examples.some((ex) => ex?.mn && LATIN_RUN.test(ex.mn))) {
    flags.push(flag("example_latin", "medium", "Жишээ өгүүлбэрийн MN-д латин үсэг орсон."));
  }

  const first = examples.find((ex) => ex?.ja);
  if (first) {
    const ja = String(first.ja);
    const kanjiRun = [...word].filter((ch) => KANJI.test(ch)).join("");
    const needle = kanjiRun || word.slice(0, 2);
    if (needle && !ja.includes(needle) && !ja.includes(word)) {
      flags.push(flag("example_word_missing", "medium", "Эх өгүүлбэрт тухайн үг харагдахгүй — жишээ таарч байгаа эсэхийг шалгана уу."));
    }
    if (POLITE_JP.test(ja) && first.mn && CASUAL_MN.test(String(first.mn))) {
      flags.push(flag("register_mismatch", "low", "Япон жишээ хүндэтгэлтэй (です/ます) ч MN нь дотно хэлбэртэй (чи) байна."));
    }
  }

  /* Хаалт доторх тайлбарыг хасч шалгана: «тайлах (хувцас)» — үйл үг. */
  const bareMn = mn.replace(/\s*[（(][^）)]*[）)]\s*$/u, "").trim();
  if ((item.en?.[0] ?? "").startsWith("to ") && bareMn && !VERB_END.test(bareMn)) {
    flags.push(flag("pos_cue_missing", "low", "EN үйл үг (\"to …\") ч MN-д үйл үгийн төгсгөл харагдахгүй."));
  }

  if (mn && /\s{2,}/.test(mn)) {
    flags.push(flag("double_space", "low", "Давхар зай — цэвэрлэхэд хангалттай."));
  }

  const suggestedMn = mn && MECHANICAL_SUGGESTION(mn) !== mn ? MECHANICAL_SUGGESTION(mn) : null;

  return {
    flags,
    suggestedMn,
    suggestedKind: suggestedMn ? "mechanical" : null,
    contentHash: contentHash(item),
  };
}

export function buildPrecheck(root = ROOT) {
  const golden = readGolden(root);
  const live = loadLiveVocab(root);
  const items = {};
  const byCode = {};
  const bySeverity = { high: 0, medium: 0, low: 0 };
  let flagged = 0;
  let missing = 0;
  for (const entry of golden.items) {
    const item = live.get(entry.id);
    if (!item) { missing += 1; continue; }
    const result = precheckItem(item);
    items[entry.id] = result;
    if (result.flags.length) flagged += 1;
    for (const f of result.flags) {
      byCode[f.code] = (byCode[f.code] ?? 0) + 1;
      bySeverity[f.severity] += 1;
    }
  }
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: "heuristic-precheck-v1",
    readOnly: true,
    note: "AI_PRECHECK — зөвхөн санал. Хүний шийдвэр (approved/edited/rejected) энд хэзээ ч бичигдэхгүй.",
    goldenSize: golden.items.length,
    items,
    summary: { flagged, missing, byCode, bySeverity },
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const report = buildPrecheck();
  const out = path.join(ROOT, PRECHECK_FILE);
  if (process.argv.includes("--stdout")) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    fs.writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    console.log(`✓ ${PRECHECK_FILE} — ${report.goldenSize} зүйл, ${report.summary.flagged} нь анхааруулгатай`);
    const top = Object.entries(report.summary.byCode).sort((a, b) => b[1] - a[1]).slice(0, 8);
    console.log(`  төрөл: ${top.map(([k, n]) => `${k} ${n}`).join(" · ") || "—"}`);
    console.log(`  түвшин: high ${report.summary.bySeverity.high} · medium ${report.summary.bySeverity.medium} · low ${report.summary.bySeverity.low}`);
    if (report.summary.missing) console.log(`  ⚠ эх контентгүй ${report.summary.missing} зүйл`);
    console.log("  Хүний шийдвэр: npm run dev → http://localhost:5173/#/dev/review");
  }
}
