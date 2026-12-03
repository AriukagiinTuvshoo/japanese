# Feature-by-Feature Audit

Огноо: 2026-12-03 · Арга: код унших + ажиллуулсан тест + өгөгдлийн хэмжилт. UI-г browser-оор бүх урсгалаар нь дараагүй (хэсэг 3-т тодорхой бичсэн).

Тайлбар: **Implemented** = код байгаа; **Actual** = хэрэглэгчид үнэхээр ажиллаж буй; **Verified** = энэ аудитэд ажиллуулж/хэмжиж баталсан.

---

## 0. Хураангуй хүснэгт

| Боломж | Implemented | Actual | Verified | Гол асуудал |
|---|---|---|---|---|
| Кана (хирагана/катакана) | ✅ | ✅ | partial | 46+46, stroke дасгал OK |
| Үгийн сан N5–N1 | ✅ | ✅ | ✅ | 10,461; MN curated 0 |
| Ханз + зурлага | ✅ | ✅ | ✅ | 2,794; mnemonic 3% |
| Дүрэм N5–N1 | ✅ | ✅ | ✅ | 526; 69% холбоосгүй |
| Уншлага | ✅ | ⚠️ | ✅ | 20 эх, 2 асуулт/эх |
| Сонсгол | ⚠️ | ❌ | ✅ | 0 хичээл, зөвхөн TTS |
| Flashcards / SRS | ✅ | ✅ | ✅ | 499 тестийн нэг хэсэг |
| Quiz (8 горим) | ✅ | ✅ | ✅ | id тогтвортой (Phase 2.2 зассан) |
| JLPT mock exam | ✅ | ✅ | ✅ | 3 хэсэг, blueprint тест |
| Placement test | ✅ | ✅ | ✅ | 8 тест |
| Өдрийн план / curriculum | ✅ | ✅ | ✅ | 5 план |
| Progress / stats | ✅ | ✅ | ✅ | `stats.ts` нэг эх сурвалж |
| Алдааны дэвтэр | ✅ | ✅ | ✅ | 40 тест |
| Бичих дасгал | ✅ | ✅ | ✅ | stroke 17 тест |
| XP / achievements | ✅ | ✅ | ✅ | gamification |
| Account / backup | ⚠️ | ⚠️ | ✅ | JSON export/import; cloud БИШ |
| Cloud sync | ❌ | ❌ | ✅ | endpoint 404 |
| Admin CMS | ⚠️ | ❌ | ✅ | UI байгаа, API 404 |
| Gemini AI exam | ✅ | ❌ production | ✅ | deploy дээр 404; локал 503 |
| PWA / offline | ✅ | ⚠️ | partial | SW prod-only, фонт cache-гүй |

---

## 1. Кана

- **Implemented:** `src/data/kana.ts`, `src/pages/Kana.tsx`, `StrokePad`.
- **Actual:** hiragana/katakana бүрэн; бичих дасгал `stroke.ts` compare.
- **Батлагдсан:** `stroke.test.ts` 17 тест; хоосон талбар 0% (өмнө 15% байсан алдаа зассан).
- **Дутагдал:** дуудлагын дасгал байхгүй (зөвхөн TTS); канагийн мнемоник байхгүй.
- **Severity:** P2.

## 2. Үгийн сан

- **Implemented:** 5 JSON (N5 1,074 / N4 1,080 / N3 2,279 / N2 2,338 / N1 3,690), хайлт, шүүлт, SRS, favorites, WordDetail.
- **Actual:** 10,461 үг ачаалагдана; жишээ 13,718.
- **Батлагдсан (data:audit):** `curated 0 / draft 7,380 / auto 3,081`; MN жишээ 13,718/13,718; латин хольц 0; duplicate id 0.
- **Гол дутагдал:**
  - **P0** — Монгол утга бүгд хянагдаагүй (`reviews.json` 0 бичлэг).
  - **P1** — 3,216 үг (30.7%) жишээ өгүүлбэргүй.
  - **P1** — 1,060 «давхардсан утгын бүлэг» (нэг MN утга олон өөр үгэнд) — контекстээ алдсан эрсдэл.
  - **P2** — 2,170 жишээ (16.1%) фуриганагүй.
- **Шалгаагүй:** 13,718 жишээ өгүүлбэрийн утга зүйн зөв байдал (хүний лингвистик шалгалт шаардна).

## 3. Ханз ба зурлага

- **Implemented:** 2,794 ханз, `kanji-data` + KanjiVG stroke, radicals, compounds (`w[]` 11,720), mnemonic field, `KanjiStudy`, `KanjiDenseGrid`.
- **Батлагдсан:** radical дутуу 0 / буруу 0; ялгаатай radical 212; stroke 2,794; duplicate 0; холбоос үг 11,720 (тасарсан 0).
- **Дутагдал:**
  - **P0** — 11,720 `w[].mn` бүгд хянагдаагүй (`data:review:check` = 1); Phase 37-д 8 баталгаажсан утгын алдаа.
  - **P1** — mnemonic ердөө 84 (3.0%) — N1-д 0.
  - **P2** — 725 ханз (25.9%) холбоос үггүй.

## 4. Дүрэм

- **Implemented:** 526 (N5 81 / N4 98 / N3 101 / N2 123 / N1 123), MN тайлбар 526, жишээ 1,526, `grammar-links.json`, GrammarDetail.
- **Батлагдсан:** фуригана дутуу 0; `grammarExplained` 526.
- **Дутагдал:**
  - **P1** — 363 (69.0%) дүрэмд `related` холбоос байхгүй → ижил/ойролцоо дүрмийн харьцуулалт хийх боломжгүй.
  - **P1** — зөвхөн 81 нь `curated`; 445 `auto`.
  - **P2** — дүрмийн дасгал нь зөвхөн quiz төрөл; бүтэц (SOV, conjugation) заах дасгал байхгүй.

## 5. Уншлага

- **Implemented:** `src/pages/ReadingList.tsx`, `ReadingDetail.tsx`, `content/reading.json`, `XRayText` (үг/ханз задлах).
- **Батлагдсан:** 20 эх — **түвшин бүрт яг 4**; эх бүрт **дунджаар 2.0 асуулт**; glossary 5.3; `why` тайлбар 100%; фуригана body-д `{漢字|かんじ}` хэлбэрээр.
- **Дутагдал:**
  - **P0** — JLPT унших хэсэгт (N5–N1) 4 эх хангалтгүй; бодит шалгалтад 4–6 урт эх байдаг.
  - **P1** — 2 асуулт нь «ойлголт» хэмжихэд хангалтгүй (main idea, inference, information retrieval тус бүр шаардна).
  - **P2** — N1 эхүүд дүрмийн задлал, ханзны түвшин шалгах хэрэгсэл хязгаарлагдмал.
- **Дээж (read-n5-1):** 3 өгүүлбэр, 5 glossary, 2 асуулт — чанар зөв, гэхдээ хэт богино.

## 6. Сонсгол

- **Implemented:** `ListeningList`, `ListeningDetail`, `content/listening.json`, `FALLBACK_LESSONS` (хоосон), TTS (`speechSynthesis`).
- **Actual:** **0 хичээл**. `FALLBACK_LESSONS = []` (`src/data/listening-fallback.ts`).
- **Дутагдал:**
  - **P0** — сонсголын сан бүрэн хоосон; мета «0» гэж зөв бичсэн.
  - **P0** — диктант, shadowing, дуудлагын үнэлгээ байхгүй.
  - **P1** — TTS нь байгалийн яриа биш; JLPT 聴解-ийн хурд/интонац хангалтгүй.
- **Эрсдэл:** лицензгүй аудио авах нь хууль зөрчинө; YouTube embed нь лиценз/блоклолтын эрсдэлтэй (код дээр зөвхөн embed, татахгүй гэж бичсэн).

## 7. Flashcards / SRS

- **Implemented:** `src/lib/srs.ts`, `Session.tsx`, `flashcard.ts`, 4 үнэлгээ (Again/Hard/Good/Easy), preview интервал, memory stats.
- **Actual:** custom FSRS-*маягийн* хуваарь: `st`, `df`, `R = exp(-t/S)`, 365 хоногийн cap, ±5% deterministic fuzz.
- **Батлагдсан:** 12+ тест; deterministic; preview = бодит хуваарь.
- **Дутагдал:**
  - **P2** — жинхэнэ FSRS биш: параметрүүд тогтмол (`ST_FIRST`, `ST_BOOST`, `DF_DELTA`), хэрэглэгчийн түүхээр optimize хийхгүй, desired retention тохируулга байхгүй.
  - **P2** — review log (бүрэн түүх) хадгалахгүй — ирээдүйд FSRS optimize хийхэд өгөгдөл дутуу.
  - **P1** — цаг нь төхөөрөмжийн `Date.now()` (A-06).

## 8. Quiz (8 горим)

- **Implemented:** `QUIZ_MODES`, `buildQuiz`, `QuizRunner`, `profile.quiz.count` хадгалалт.
- **Батлагдсан:** `quizKind.ts` тогтвортой id + legacy mapping (Phase 2.2-ийн P1 зассан); `QuizRunner` `log:false` дэмждэг тул mock exam давхар бүртгэгдэхгүй; `stats.ts` нэг эх сурвалж.
- **Дутагдал:**
  - **P1** — асуултын хүндрэл нь түвшинд тулгуурласан, хэрэглэгчийн чадварт adaptive биш.
  - **P2** — grammar/reading асуултын `Mistake.id` заримдаа `q.id` (тогтворгүй) — `QuizRunner.tsx:98`.
  - **P2** — quiz түүхийн бүрэн жагсаалт байхгүй (Progress дээр хязгаарлагдмал).

## 9. JLPT mock exam

- **Implemented:** `study.ts` blueprint, 3 хэсэг, хэсгийн доод оноо 19/60, `examSession.ts` autosave/resume, `recordExam`.
- **Батлагдсан:** 24 тест; «blueprint integrity» — асуулт бүр тухайн түвшинд; төлөвлөсөн тоо яг.
- **Дутагдал:**
  - **P0** — асуултын сан нь vocabulary/kanji/grammar-аас автомат үүсдэг; **сонсгол 0** тул 聴解 хэсэг mock exam-д бодит агуулгагүй (TTS/хоосон).
  - **P1** — N2/N1-ийн хүндрэл нь зөвхөн түвшний шошгоор; статистик хүндрэлийн калибраци байхгүй.
  - **P1** — «албан ёсны JLPT» гэж ойлгогдох эрсдэл — UI-д AI гэж тэмдэглэсэн ч mock exam-ийн эх сурвалж тодорхой биш.

## 10. Placement test

- **Implemented:** `placement.ts`, 8 тест, `profile.placement`.
- **Actual:** ажилладаг; түвшин тогтоох 10–20 асуулт.
- **Дутагдал:** P2 — адаптив биш (хариултаас хамаарч хүндрэл өөрчлөгдөхгүй).

## 11. Өдрийн план / curriculum

- **Implemented:** `content/curriculum.json` 5 план (N5–N1), `plan.ts`, `Today.tsx`, `Plan.tsx`, `Course.tsx`.
- **Батлагдсан:** 5 план; өдрийн даалгавар SRS due + сул тал дээр; `plan.test.ts`, `today.test.ts`, `course.test.ts`.
- **Дутагдал:** P2 — шалгалтын огноо/сул тал дээр автомат дахин төлөвлөлт хязгаарлагдмал; curriculum-ийн өдрийн агуулга статик.

## 12. Progress / stats

- **Implemented:** `stats.ts`, `Progress.tsx`, 30 хоногийн heatmap, memory stats.
- **Батлагдсан:** accuracy clamp, `weakestAreas` нэг эх сурвалж; 14+ тест.
- **Дутагдал:** P2 — түвшин тус бүрийн quiz accuracy dashboard бүрэн биш; WPM/унших хурд байхгүй.

## 13. Алдааны дэвтэр

- **Implemented:** `Mistakes.tsx`, `deletions.ts` tombstones, `resolved` counter.
- **Батлагдсан:** 40 тест; merge дээр `count`/`resolved` monotonic.
- **Дутагдал:** P2 — grammar/reading id тогтворгүй (8-тай ижил).

## 14. Бичих дасгал

- **Implemented:** `StrokePad`, `writing.ts`, `writing.best`, SRS `recordWriting`.
- **Батлагдсан:** 17 + 6 тест; crash зассан; хоосон талбар 0%.
- **Дутагдал:** P2 — зурлагын чиглэл/дарааллын оноо байгаа ч хэрэглэгчид алдаатай зурлагыг тодорхой зааж өгөх визуал хязгаарлагдмал.

## 15. XP / achievements

- **Implemented:** `gamification.ts`, `Achievements.tsx`.
- **Actual:** XP нэгдсэн; mock exam давхар XP асуудал Phase 2.2-д зассан.
- **Дутагдал:** P3 — achievement нь зөвхөн дотоод төлөв; нийгмийн/хуваалцах боломжгүй (шаардлагагүй).

## 16. Account / backup

- **Implemented:** `AccountModal` (profile/settings/backup), JSON export/import, reset.
- **Actual:** **локал профайл**; «Локал-only» chip шударга.
- **Дутагдал:**
  - **P0** — cloud account байхгүй (A-02).
  - **P1** — автомат нөөцлөлт байхгүй (A-05).
  - **P2** — import хийхэд schema future/corrupt шалгалт `importJSON`-д байгаа эсэхийг Phase 1-д тестээр баталгаажуулах.

## 17. Admin CMS

- **Implemented:** `Admin.tsx` — overview/queue/import гурван таб, `api.admin*` дуудлага.
- **Actual:** **ажиллахгүй** — серверт `/api/admin/*` байхгүй (404 хэмжсэн). UI нь Spinner → ErrorBox.
- **Дутагдал:**
  - **P0** — контентын хяналтын ажлын урсгал (review queue) UI-аас ажиллахгүй; бодит review нь CLI (`scripts/review-mn.mjs`).
  - **P1** — admin authorization сервер талд байхгүй (endpoint байхгүй тул эрсдэл түр далд).
- **Зөв шийдвэр:** Phase 1–2-д UI биш, CLI review workflow-г ашиглах (аль хэдийн ажилладаг).

## 18. Gemini AI exam

- **Implemented:** `AiExamPanel`, `aiClient.ts`, `aiExam.ts` (валидаци), `server/generate.ts`, `api/exam/generate.ts`, 34+ тест.
- **Actual:** локал сервер дээр health 200; **generate 503** (`unavailable`) — өнөөдрийн хэмжилт. Production дээр endpoint огт байхгүй.
- **Дутагдал:**
  - **P0** — deploy (A-01).
  - **P1** — бодит чанар хүнээр үнэлэгдээгүй; өнөөдрийн 503 нь дахин батлав.
  - **P1** — зардлын өдрийн хязгаар байхгүй (зөвхөн 8/10 мин/IP); нэг хэрэглэгч олон IP-ээр зарцуулж болно.
  - **P2** — AI асуулт SRS-д шууд орохгүй (зөвхөн дасгал) — энэ нь зөв, гэхдээ «AI багш» биш.

## 19. PWA / offline

- **Implemented:** `manifest.webmanifest`, `sw.js`, `main.tsx` production-only бүртгэл.
- **Actual:** SW нь shell + `/data/**` cache; navigation network-first.
- **Дутагдал:**
  - **P1** — Google Fonts (Manrope, Noto Sans/Serif JP, JetBrains Mono) cross-origin тул SW кэшлэхгүй (`sw.js:24` origin шалгалт) → офлайн үед фонт солигдоно.
  - **P2** — SW `VERSION = "v1"`; шинэ deploy дээр data cache хуучин үлдэж болзошгүй (cache-first, version bump автомат биш).
  - **P2** — `/api` кэшлэхгүй нь зөв, гэхдээ AI офлайн үед UI мессеж тодорхой эсэхийг шалгах.
- **Батлагдсан:** `test:smoke` served build дээр ажилладаг (CI).

## 20. Хайлт

- **Implemented:** `SearchPalette`, `loadSearchIndex()` 1.06 MB.
- **Дутагдал:** P2 — индекс бүхэлдээ нэг файл; эхний ачаалалд 1 MB.

---

## Хамгийн чухал 5 функцын шийдвэр

1. **Контентын хяналт (P0):** шинэ UI биш — одоо байгаа CLI review workflow-г бодитоор ажиллуулах.
2. **Сонсгол (P0):** лицензтэй эх сурвалжтай эхлэх; 0-ээс 20 хичээл рүү.
3. **Deploy/AI (P0):** host шийдвэр; эс бөгөөс AI-г нуух.
4. **Auth/sync (P1):** Phase 5; одоо автомат нөөцлөлтөөр эрсдэлийг бууруулах.
5. **PWA фонт (P1):** фонтыг self-host хийх — офлайн бүтэн болно.
