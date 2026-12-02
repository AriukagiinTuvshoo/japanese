# Phase 38 — Mongolian Content Review Workflow & Safe Release

## 1. Baseline

- Branch: `freebuff/role-you-are-a-principal-engineer-product-lead-jap-87d45292-7f30-4486-b9e3-0c284d722511`
- HEAD: `9f10d34`
- Working tree already contained Phase 31–37 changes; nothing was reset, cleaned, stashed or reverted.
- Phase 37 report artifacts were kept unchanged:
  - `phase37-content-audit.md`
  - `phase37-review-summary.md`
  - `phase37-record-diff.json`
- `public/data`: 22 files hashed before and after Phase 38 — all 22 hashes matched.
- No commit, push, merge, deploy, or `public/data` apply was performed.

## 2. Used Phase 37 findings

- 11,720 kanji `w` rows; 11,589 candidate values changed structurally, but semantic review is still required.
- P0 high-confidence errors were used as the first review targets, not auto-fixed:
  - `0e2efb14b6` 花火
  - `f671b4241c` 円
  - `j1500690` 復改
  - `903f33a220` 高速
  - `5d038b3b98` 冊
  - `4c23dad704` 素直
  - `6133bbcb0c` 炊く
  - `3b96c00a5b` 湧く
- P1 mixed/ambiguous glosses and P2 shared-gloss clusters remain queued; shared gloss alone is not treated as an error.

## 3. Review workflow

- Store: `content/mn/reviews.json`, version 1, keyed only by stable vocab ID.
- Record fields: `status`, `word`, `reading`, `english`, `candidateGloss`, `candidateHash`, `reviewedGloss`, `reviewedHash`, `source`, `reviewedAt`.
- Statuses: `draft`, `auto`, `reviewed`, `rejected`; runtime states additionally distinguish `unreviewed`, `pending` and `stale`.
- `reviewed` is valid only when:
  - the record is structurally valid;
  - `candidateHash` equals the reviewed candidate value;
  - `reviewedHash` equals `reviewedGloss`;
  - the current content still matches either the reviewed candidate or the applied reviewed value.
- If content changes after review, the review becomes `stale`; build and release validation fail. A stale review cannot silently pass.
- `rejected` never counts as release-ready.
- `draft` and `auto` remain review-required.
- Duplicate JSON keys, malformed hashes, orphan stable IDs, index-like IDs, word/reading/English mismatch, pending reviews, and stale reviews are validation errors.
- Build applies a reviewed gloss only on an exact candidate-hash match; applied values are marked `mq: "curated"`.
- Release gate: every kanji `w[].mn` row must resolve to a currently valid `reviewed` record. This threshold is intentionally strict and visible.
- CLI:
  - `npm run data:review -- list|queue|show|set|validate|check`
  - `npm run data:review:validate`
  - `npm run data:review:check`

## 4. Changed files

- `scripts/lib/mn-review.mjs` — review schema, hashes, statuses, apply, validation, deterministic serialization.
- `scripts/review-mn.mjs` — stable-ID CLI and release gate.
- `scripts/lib/mn-review.test.mjs` — review unit tests.
- `content/mn/reviews.json` — initial empty review store.
- `scripts/lib/data-pipeline.mjs` — `mn/reviews.json` is required content.
- `scripts/build-data.mjs` — load review store, apply reviewed gloss, assert review integrity.
- `scripts/validate-data.mjs` — review store validation and status reporting.
- `scripts/lib/data-pipeline.test.mjs` — review fixture, reviewed apply, stale review failure.
- `package.json` — `data:review`, `data:review:validate`, `data:review:check`.

## 5. Actual review coverage

- Review records: **0**
- Reviewed: **0**
- Unreviewed kanji `w` rows: **11,720**
- Pending: **0**
- Stale: **0**
- Rejected: **0**
- `data:review:validate`: exit **0** (empty store is structurally valid)
- `data:review:check`: exit **1** (0 of 11,720 `w` rows are reviewed)
- `public/data` remains the prior artifact; no reviewed value was applied.

## 6. Verification

| Check | Exit | Result |
|---|---:|---|
| Vitest | 0 | 29 files, 489 tests passed; 7 new review tests |
| Typecheck | 0 | `tsc -b --noEmit` |
| Production build | 0 | Vite build succeeded |
| Smoke test | 0 | index, assets, data, SPA fallback |
| Route regression | 0 | all routes passed |
| Build integration | 0 | reviewed apply, stale rejection, determinism |
| Review CLI `set` / `show` / `validate` | 0 / 0 / 0 | stable-ID workflow works |
| Review CLI `check` with one review | 1 | correctly blocks 11,719 unreviewed rows |
| `public/data` SHA-256 | 0 | 22/22 files unchanged |
| `git diff --check` | 0 | no whitespace errors |
| `data:validate` | 1 | 2 pre-existing content errors, 3 warnings |

`data:validate` currently reports:

- `meta.sources` missing.
- `meta.content.readingPassages`: meta 0 ≠ actual 8.
- Warnings: 3,201/13,718 vocab example furigana missing; 16/1,526 grammar example furigana missing; 15 mixed Latin/English MN glosses.

These are not introduced by Phase 38 and were not bulk-edited.

## 7. Git status

Phase 31–37 changes remain in the working tree. Phase 38 additions are the review library, CLI, review store, tests, package scripts, and the build/validator integration. No files were committed; the report artifacts from Phase 37 remain untouched.

## 8. Release decision

**NO-GO.**

Reason: no `w[].mn` value has a current, hash-bound `reviewed` record. The safe release gate correctly refuses to publish. The workflow is ready, but the content is not reviewed.

## 9. Phase 39 proposal

1. Review the eight P0 values through the CLI, with explicit corrected Mongolian glosses and provenance; rebuild into a temporary candidate and verify the review is applied as `curated`.
2. Review P1 and define a staged release threshold if reviewing all 11,720 rows is not feasible in one cycle; do not silently lower the gate.
3. Fix the two pre-existing `data:validate` errors (`meta.sources`, `readingPassages`) before any candidate promotion.
4. Add reviewer-oriented CI output only if needed; no new UI is required for the JSON/CLI workflow.
