#!/usr/bin/env node
/**
 * GOLDEN SET ХҮНИЙ ХЯНАЛТЫН БАЙДАЛ + TTS ГАРЦЫН ХААЛГА.
 * ------------------------------------------------------------------
 * `golden-decisions.json`-ыг LIVE контенттой тулгаж, `contentHash` таарч байгаа
 * шийдвэрийг л хүчинтэй гэж тоолно. `READY_FOR_TTS: YES` бол зөвхөн бүх 200
 * зүйл хүнээр approved/edited болсон үед — rejected/pending/stale байвал NO.
 *
 * Ашиглах:
 *   npm run content:review-status            # хүн уншихад
 *   npm run content:review-status -- --json  # машин уншихад
 *   npm run content:review-status -- --strict  # бэлэн биш бол exit 1
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDecisions, loadLiveVocab, readGolden, reviewSummary, reviewStatus } from "./lib/golden-review.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const golden = readGolden(ROOT);
const live = loadLiveVocab(ROOT);
const decisions = loadDecisions(ROOT);
const summary = reviewSummary(golden, live, decisions);

const stale = summary.staleIds.slice(0, 12).map((id) => {
  const item = live.get(id);
  const status = reviewStatus(id, item ?? null, decisions);
  return { id, w: item?.w ?? "?", reason: status.reason ?? "?" };
});

const payload = {
  golden: { size: golden.size ?? golden.items.length, version: golden.version, createdAt: golden.createdAt ?? null },
  decisionsFile: "content/mn/golden-decisions.json",
  decisions: Object.keys(decisions.decisions ?? {}).length,
  summary,
  stale,
  readyForTts: summary.readyForTts,
};

if (args.includes("--json")) {
  console.log(JSON.stringify(payload, null, 2));
} else {
  const { total, approved, edited, rejected, pending, stale: staleCount, reviewed, valid, remainingForApproval, unreviewed } = summary;
  console.log(`Golden Set: ${total} зүйл (vocab)`);
  console.log(`  approved ${approved} · edited ${edited} · rejected ${rejected} · pending ${pending} · stale ${staleCount}`);
  console.log(`  хянасан ${reviewed}/${total} · хүчинтэй (TTS-д ашиглах) ${valid}/${total}`);
  console.log(`  100% зөвшөөрөлд дутуу: ${remainingForApproval} · хяналт хүлээж буй: ${unreviewed}`);
  if (stale.length) {
    console.log("  stale (контент өөрчлөгдсөн) — дахин харах:");
    for (const s of stale) console.log(`    ${s.id} ${s.w} — ${s.reason}`);
    if (summary.staleIds.length > stale.length) console.log(`    … өөр ${summary.staleIds.length - stale.length}`);
  }
  const levels = Object.entries(summary.byLevel).map(([lvl, c]) => `${lvl} ${c.approved + c.edited}/${c.total}`);
  console.log(`  түвшнээр (approved+edited): ${levels.join(" · ")}`);
  console.log(`READY_FOR_TTS: ${summary.readyForTts ? "YES" : "NO"}`);
  if (!summary.readyForTts) {
    console.log("  → TTS (Step #3) зөвхөн READY_FOR_TTS: YES үед ажиллана.");
  }
}

if (args.includes("--strict") && !summary.readyForTts) process.exitCode = 1;
