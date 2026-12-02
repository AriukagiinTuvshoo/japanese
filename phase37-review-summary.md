# Phase 37 — Review Summary

**Decision: NO-GO for the full candidate.**
**`public/data` was not modified.**

## What was checked

- Phase 36 code, tests, deterministic build, source metadata, and release gate.
- Current `public/data` versus an isolated candidate in `.cache/phase37-sandbox/candidate`.
- All 11,720 `kanji.w[]` rows, including the 11,589 changed `w[].mn` values.
- Vocabulary, kanji, grammar, examples, references, search index, metadata, and N1 ordering.

## Main result

The `w[].mn` **links are structurally correct**:

- 0 missing vocab references.
- 0 ambiguous references.
- 0 `w.mn` values differing from the linked vocab’s primary gloss.
- 0 added/removed rows.
- 0 duplicate row keys.
- 0 rows whose word does not contain the kanji.
- 11,589 old English values replaced by Mongolian values.

The **content is not release-safe**:

- 8,039 changed rows are `draft`; 3,550 are `auto`; **0 are `curated`**.
- 752 shared-gloss groups; some collapse distinct meanings.
- Confirmed errors include:
  - `花火` → `цэнхэр` (“blue”, not fireworks)
  - `円` → `дугуй, юань` (yen rendered as Chinese yuan)
  - `復改` → `тэрэг буцах` (“carriage return” as a vehicle)
  - `高速` → `хурдан хөдөлгүүр` (“fast engine”, not high speed)
  - `冊` → `ном` (“book”, not a counter)
  - `素直` → `энгийн` (“simple”, not obedient)
  - `炊く` / `湧く` → `буцалгах` (over-broad/wrong sense)
- 19 changed values still contain Latin/English fragments.
- Metadata/source fixes in the candidate are correct: 4 sources, SHA-256, and `readingPassages: 8`.

## Verification

| Check | Exit |
|---|---:|
| Candidate build | 0 |
| Candidate validation | 0 (0 errors, 3 warnings) |
| Repeated build diff | 0 |
| Full Vitest suite | 0 (480 tests) |
| Typecheck | 0 |
| App build | 0 |
| Smoke | 0 |
| Routes | 0 |
| Current `public/data` validation | 1 (2 expected stale-metadata errors) |
| Public data hash check | 0 |

## Next action

Do not apply the candidate wholesale. Start Phase 38 with the high-confidence semantic errors, then the shared-gloss groups, then the remaining `w.mn` rows. Apply the provenance/metadata fix separately.

Full evidence: `phase37-content-audit.md` and `phase37-record-diff.json`.
