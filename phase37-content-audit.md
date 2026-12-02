# Phase 37 — Content Quality Audit & Candidate Review

**Status:** Audit complete; no data applied.
**Date:** 2026-11-10
**Scope:** `content/`, `public/data/`, generated candidate under `.cache/phase37-sandbox/`
**Review artifact:** `phase37-record-diff.json` (11,589 changed rows)
**Summary artifact:** `phase37-review-summary.md`

---

## 1. Baseline

| Item | Value |
|---|---|
| Branch | `freebuff/role-you-are-a-principal-engineer-product-lead-jap-87d45292-7f30-4486-b9e3-0c284d722511` |
| HEAD | `9f10d340fa0aa8422a14c9e03c86fd216cb1d92b` |
| Modified tracked files at start | 15 |
| Untracked files at start | 5 |
| `public/data` files hashed before/after | 22 |
| `public/data` changed by Phase 37 | **No** |

Phase 31–36 changes were preserved. No reset, clean, stash, checkout, revert, commit, push, merge, tag, or deploy was performed. No `.env`, API key, token, or secret was read or printed.

The candidate was generated in an isolated sandbox:

```text
.cache/phase37-sandbox/
  scripts/       copied working-tree scripts
  content/       copied working-tree content
  src/           copied UI source needed by the validator
  .cache/sources downloaded sources
  candidate/     generated data
```

The main worktree was not used as `DATA_OUT_DIR`. `public/data` was never the build target.

---

## 2. Phase 36 implementation audit

### Confirmed

- `scripts/lib/data-pipeline.mjs`
  - `REQUIRED_SOURCE_IDS = openjlpt, kanji-data, kanjivg, jmdict`
  - `parseSourceLock()` validates source ID, name, URL, license, 64-hex SHA-256, and ISO `retrievedAt`.
  - `buildTimestamp()` uses the latest source `retrievedAt`; `SOURCE_DATE_EPOCH` overrides it.
- `scripts/build-data.mjs`
  - Calls `parseSourceLock()` before writing.
  - Writes `meta.sources` with source `sha256`.
  - Uses `buildTimestamp()` instead of `new Date()`.
  - Passes `DATA_CONTENT_DIR` to the staged validator.
- `scripts/validate-data.mjs`
  - Validates vocab/kanji/grammar schema, duplicate IDs/characters, required fields, examples, furigana format, relations, search references, machine stable keys, metadata counts, content counts, source metadata, and i18n EN block.
  - Current `public/data` fails with 2 errors:
    - `meta.sources` empty.
    - `meta.content.readingPassages: meta 0 ≠ бодит 8`.
- `scripts/lib/data-pipeline.test.mjs`
  - 15 tests pass, including source-lock rejection, deterministic timestamp, deterministic output, missing example Japanese text, and index-key rejection.
  - Full suite: **28 files, 480 tests passed**.

### Phase 36 report claim corrected

The Phase 36 summary said vocabulary and grammar were “identical” across all levels. The candidate and current `public/data` are semantically identical for all 10 vocab/grammar files, but `vocab/n2.json` and `grammar/n2.json` are not byte-identical because of serialization/line-ending differences. The record values are identical. This is a reporting precision issue, not a data regression.

### Pipeline verification

| Check | Result |
|---|---|
| `node scripts/fetch-sources.mjs` in sandbox | exit 0; 104,369 candidates |
| Candidate build | exit 0 |
| Candidate `validate-data` | exit 0; 0 errors, 3 warnings |
| Repeated candidate build | exit 0; `diff -qr` between builds exit 0 |
| Current `public/data` validate | exit 1; 2 expected stale-metadata errors |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0 |
| `npm run test:smoke` | exit 0 |
| `npm run test:routes` | exit 0 |
| `npx vitest run` | exit 0; 480 tests |

---

## 3. Content quality findings

### 3.1 Coverage and curation state

| Dataset | Count | Curation |
|---|---:|---|
| Vocabulary | 10,461 | 7,380 `draft`, 3,081 `auto`, **0 `curated`** |
| Kanji | 2,794 | 1,040 `draft`, 1,754 `auto`, **0 `curated`** |
| Grammar | 526 | 445 `auto`, 81 `curated` |
| Vocabulary examples with MN | 13,718 / 13,718 | machine/draft corpus |
| Grammar examples with MN | 1,526 / 1,526 | machine/draft corpus |
| `w[]` rows | 11,720 | 8,140 `draft`, 3,580 `auto`, **0 `curated`** |

The app’s “auto/draft” status is therefore accurate. It is not evidence of human correctness.

### 3.2 Schema and reference checks

Candidate result: **0 errors**.

- 0 duplicate vocabulary IDs.
- 0 duplicate kanji characters.
- 0 duplicate grammar IDs.
- 0 duplicated `word|reading` groups.
- 0 broken vocab → kanji references.
- 0 broken kanji → vocab references.
- 0 broken grammar `related` links.
- 0 search-index reference failures.
- 0 empty vocab MN arrays.
- 0 empty examples.
- 0 missing example MN translations.

### 3.3 Known content gaps

| Finding | Count | Severity | Evidence |
|---|---:|---|---|
| Kanji with no English meanings | 2 | Medium | `𠮟` (`N1`), `剝` (`N1`); `en: []` |
| Kanji with no radical | 390 | Medium | N1 389, N2 1 |
| Kanji with neither on nor kun reading | 1 | Medium | `𠮟` |
| Vocabulary examples missing furigana | 3,201 / 13,718 (23.3%) | Medium | `fg` absent |
| Grammar examples missing furigana | 16 / 1,526 | Low | `fg` absent |
| MN vocab glosses containing Latin | 15 | Medium | `j2136050`, `j2079370`, `j1309710`, etc. |
| Repeated gloss across different words | 752 groups | Warning | Largest groups have 6 distinct words |

These are source/translation gaps, not schema failures. `𠮟` and `剝` are explicitly documented in `content/mn/REVIEW_NEEDED.md` as requiring source verification.

### 3.4 Examples

- All 13,718 vocabulary examples have `mn`.
- All 1,526 grammar examples have `mn`.
- The presence of `mn` does not establish translation accuracy; `content/mn/REVIEW_NEEDED.md` states the 20,406-row machine batch is unreviewed.

---

## 4. `w[].mn` mapping audit

This is the central Phase 37 question.

### 4.1 Structural result: links are intact

| Check | Result |
|---|---:|
| Old `w` rows | 11,720 |
| Candidate `w` rows | 11,720 |
| Added rows | **0** |
| Removed rows | **0** |
| Row-order changes | **0** |
| Duplicate `kanji|word|reading|level` keys | **0** |
| Rows without matching vocab record | **0** |
| Ambiguous `word|reading|level` matches | **0** |
| `w.mn` differing from vocab’s primary gloss | **0** |
| Row word not containing its kanji | **0** |
| Old English/non-Mongolian values | 11,589 |
| Candidate values with no Cyrillic | **0** |
| Candidate values containing Latin | 19 |
| Changed rows by curation | 8,039 `draft`, 3,550 `auto`, **0 `curated`** |

**Conclusion on linkage:** every changed `w.mn` is the primary MN gloss of exactly one candidate vocabulary record with the same word, reading, and level. There is no index-based mapping, no orphan key, no stale reference, and no wrong word-to-kanji association detectable at the structural level.

This is a real improvement over the current artifact: the old `w.mn` values are mostly English (11,589 of 11,720), while the candidate is fully Cyrillic except for 19 values with Latin fragments.

### 4.2 Semantic result: not ready for wholesale approval

The 11,589 values are not human-reviewed. The audit found high-confidence semantic errors among them. These are content errors that happen to be structurally linked correctly.

| Severity | Record ID | Word | Reading | Level | Old value | Candidate value | Problem |
|---|---|---|---:|---|---|---|---|
| High | `0e2efb14b6` | 花火 | はなび | N2 | `fireworks` | `цэнхэр` | “Blue”, not fireworks. Clear wrong sense. |
| High | `f671b4241c` | 円 | えん | N3 | `circle` | `дугуй, юань` | Japanese 円 is yen; “юань” is Chinese yuan. |
| High | `j1500690` | 復改 | ふっかい | N2 | `carriage return` | `тэрэг буцах; буцах (LF+CR)` | Translates computing “carriage return” as a vehicle returning. |
| High | `903f33a220` | 高速 | こうそく | N3 | `high speed` | `хурдан хөдөлгүүр` | “Fast engine”, not high speed. |
| High | `5d038b3b98` | 冊 | さつ | N1 | `counter for books` | `ном` | “Book” instead of a counter. |
| High | `4c23dad704` | 素直 | すなお | N2 | `obedient; meek; docile` | `энгийн` | “Simple/ordinary”, not obedient. |
| High | `6133bbcb0c` | 炊く | たく | N2 | `to boil; to cook` | `буцалгах` | Japanese 炊く specifically cooks rice; “boil” loses the sense. |
| High | `3b96c00a5b` | 湧く | わく | N2 | `to boil; to grow hot; to get excited` | `буцалгах` | 湧く means well up/gush; “boil” is wrong. |
| Medium | `j2543170` | 段階 | きざはし | N3 | `stairs; stairs at the front of a noh stage` | `шат; noh тайзны урд талын шат` | Untranslated `noh`; should be `нох`. |
| Medium | `912c2148b4` | 模索 | もさく | N1 | `groping (for)` | `тэмтрэх (for)` | Untranslated `for`. |
| Medium | `j2112920` | 就き | つき | N1 | `concerning; per; on account of` | `талаар; per; -ийн улмаас` | Untranslated `per`. |
| Medium | `096c8b698e` | 未 | ひつじ | N1 | `eighth sign of Chinese zodiac (The Ram...)` | `Хятадын зурхайн найм дахь тэмдэг (The Ram...)` | Untranslated `The Ram`. |
| Medium | `j2834601` | 博士 | はくし | N1 | `doctor; PhD; Dr.` | `эмч; PhD; Доктор.` | `эмч` is a medical doctor; 博士 is a doctorate. |
| Low | `j1309710` | 指揮官 | しきかん | N3 | `commander; commanding officer; CO` | `командлагч; командлагч; CO` | Duplicate gloss and untranslated abbreviation. |

These examples are sufficient to reject “all changed values are correct” as a conclusion. They do **not** prove that every one of the 11,589 is wrong; they prove that a count-based approval is unsafe.

### 4.3 Repeated-gloss risk

There are 752 groups where different words share the same MN gloss. Many are legitimate synonyms, but some collapse meaningful distinctions:

| Candidate gloss | Words | Risk |
|---|---|---|
| `төлөвлөгөө` | 計画, 企画, 計, 予定, 構想, 策 | `計` (measure), `予定` (schedule), and `策` (policy) are not all “plan”. |
| `буцалгах` | 沸かす, 沸く, 煮える, 煮る, 炊く, 湧く | `炊く` (cook rice) and `湧く` (well up) are not boiling. |
| `цэнхэр` | 花火, 真っ青, 青, 青い | `花火` is fireworks; the others are blue. |
| `хаан` | 王様, 王, 国王, 君主, 乾 | `乾` is a zodiac/hexagram sense, not a king. |
| `ном` | 本, 書物, 書籍, 冊 | `冊` is a counter, not a book. |
| `энгийн` | 簡単, 単純, 簡素, 素直, 平凡 | `素直` is obedient/meek, not merely simple. |

The repeated-gloss check is a warning, not automatic proof of error, but it is an efficient review queue.

### 4.4 Confidence

| Claim | Confidence |
|---|---|
| Every changed `w` row points to a real, unique vocab record | High — exhaustive programmatic check |
| Old `w.mn` was mostly English; candidate is mostly Mongolian | High — exact counts |
| 11,589 changes are restricted to `mn`; no row added/removed | High — exact diff |
| All 11,589 values are semantically correct | **Rejected** — counterexamples above |
| Candidate is ready for wholesale release | **No** |

No native Mongolian/Japanese content review was performed. The semantic findings are based on Japanese source, English gloss, and Mongolian output; confidence labels reflect that limitation.

---

## 5. Candidate diff summary

### 5.1 Counts

| Dataset | Current | Candidate | Difference |
|---|---:|---:|---:|
| Vocabulary | 10,461 | 10,461 | 0 |
| Kanji | 2,794 | 2,794 | 0 |
| Grammar | 526 | 526 | 0 |
| Strokes | 2,794 | 2,794 | 0 |
| Vocabulary examples | 13,718 | 13,718 | 0 |
| Grammar examples | 1,526 | 1,526 | 0 |

### 5.2 File-level changes

- `vocab/*`: semantically identical at all levels. `n2` differs byte-wise because of formatting/line endings, not values.
- `grammar/*`: semantically identical at all levels.
- `kanji/*`: all five files differ because of `w[].mn`.
  - 11,589 changed rows.
  - 0 structural field changes (`k`, `lvl`, `s`, `g`, `f`, `en`, `mn`, `mq`, `on`, `kun`, `rad`, `mn_mem`, `src`, `sid`).
  - 0 added/removed `w` rows.
- `strokes/n1.json`: same 1,754 keys and same path values; only object key order differs.
- `index/search.json`:
  - `search.v`: identical.
  - `search.g`: identical.
  - `search.k`: same 2,794-character set, 209 positions differ because of N1 kanji order.
- `index/meta.json`:
  - `sources: 0 → 4`.
  - `content.readingPassages: 0 → 8`.
  - `builtAt`: deterministic source timestamp.
  - `counts`: same values; key order differs.
  - stale top-level `vocabDraft`/`kanjiDraft` fields are absent in candidate.

### 5.3 N1 ordering

- N1 count: `1,754` old and new.
- Same character set: **yes**.
- Positions differing: **209**.
- First 12 characters are the same; the divergence begins later.
- Root cause is the sort in `build-kanji`: frequency/strokes with no explicit character tie-breaker. Stable sort preserves insertion order for ties; source insertion order differs from the old artifact.

This is not data loss, but it is a visible ordering change and must be product-reviewed.

### 5.4 Source metadata

Candidate `meta.sources` has 4 records:

| ID | SHA-256 prefix | Retrieved |
|---|---|---|
| `openjlpt` | `e8a1b5e0742f3a9b` | 2026-11-10T02:17:18.106Z |
| `kanji-data` | `580ad1f74362756a` | 2026-11-10T02:17:18.928Z |
| `kanjivg` | `33076d83371aa720` | 2026-11-10T02:17:41.871Z |
| `jmdict` | `a4247dd9bb3148ab` | 2026-11-10T02:18:11.539Z |

---

## 6. Changed files and tests

### Phase 37 changes

Phase 37 did not change application or pipeline source code. It created only audit artifacts:

- `phase37-content-audit.md`
- `phase37-record-diff.json`
- `phase37-review-summary.md`

The generated candidate and downloaded sources remain under the ignored `.cache/phase37-sandbox/` until cleanup.

### Verification commands

| Command | Exit | Result |
|---|---:|---|
| `node scripts/fetch-sources.mjs` (sandbox) | 0 | 104,369 candidates |
| candidate `node scripts/build-data.mjs` (sandbox) | 0 | 12.6 MB output |
| candidate `node scripts/validate-data.mjs` | 0 | 0 errors, 3 warnings |
| repeated candidate build + `diff -qr` | 0 | identical output |
| public `npm run data:validate` | 1 | expected 2 stale-metadata errors |
| `npx vitest run` | 0 | 28 files, 480 tests |
| `npm run typecheck` | 0 | pass |
| `npm run build` | 0 | pass |
| `npm run test:smoke` | 0 | pass |
| `npm run test:routes` | 0 | pass |
| `sha256sum -c` 22 public files | 0 | unchanged |

---

## 7. Git status

```text
 M content/mn/machine/kanji.json
 M content/mn/machine/vocab.json
 M package.json
 M public/data/grammar/n2.json
 M public/data/vocab/n2.json
 M scripts/apply-machine-mn.mjs
 M scripts/build-data.mjs
 M scripts/fetch-sources.mjs
 M scripts/machine-translate.mjs
 M scripts/validate-data.mjs
 M src/components/AccountModal.tsx
 M src/lib/i18n.test.ts
 M src/lib/placement.test.ts
 M src/lib/store.tsx
 M vitest.config.ts
?? content/en/
?? phase37-record-diff.json
?? scripts/lib/data-pipeline.mjs
?? scripts/lib/data-pipeline.test.mjs
?? src/lib/health.test.ts
?? src/lib/health.ts
```

`public/data` remains untouched by Phase 37. The two modified `public/data` files are Phase 31–35 baseline changes.

---

## 8. Release decision

# NO-GO

**NO-GO for applying the full Phase 37 candidate and releasing it.**

Reasons:

1. The candidate is structurally valid, but 11,589 `w[].mn` values are unreviewed `draft`/`auto` content.
2. There are confirmed semantic errors in the changed set: `花火 → цэнхэр`, `円 → юань`, `復改 → тэрэг буцах`, `高速 → хурдан хөдөлгүүр`, `冊 → ном`, `素直 → энгийн`, and others.
3. The previous `w.mn` values were English; changing them to Mongolian is directionally correct, but it is a mass content change, not a mechanical metadata fix.
4. Current `public/data` is also not release-ready: it still fails the new gate on `meta.sources` and `content.readingPassages`.

**Allowed next step:** a separate, reviewed repair batch. Do not apply the candidate wholesale. The metadata/provenance fix is safe and should be separated from the `w.mn` content decision.

---

## 9. Phase 38 recommendation

1. Create a `phase38-w-mn-review` queue from `phase37-record-diff.json`; triage the 8 high-confidence errors first, then the 752 shared-gloss groups, then the remaining 11,589 rows.
2. Do not treat `mq: "draft"` or `mq: "auto"` as release approval. Require explicit human review for every `w.mn` value that changes from English to Mongolian.
3. Fix known source inconsistencies in `content/mn/REVIEW_NEEDED.md` (especially `先生/シーサン`, `半分/はんぷん`, `外出し`) before using those rows as evidence.
4. Add a validator rule that `w.mn` must equal the selected vocab’s primary MN gloss or be explicitly marked as reviewed; the current gate checks the link but not the semantic value.
5. Decide product policy for N1 ordering and `stroke` key order; values are unchanged, so this can be a separate, low-risk change.
6. Apply the metadata/source fix separately from the `w.mn` content batch, then rerun the release gate.
