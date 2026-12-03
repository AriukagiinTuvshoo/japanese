# Nihongo Dōjō — Phase 0 Master Audit · Executive Summary

- Огноо: 2026-12-03
- Repository: `AriukagiinTuvshoo/japanese`
- Branch: `freebuff/role-…-87d45292-…`
- HEAD: `f069489` (`fix(mobile): make today, plan, progress and review usable on phones`)
- Хамрах хүрээ: бүтээгдэхүүн, сургалтын чанар, өгөгдлийн үнэн зөв байдал, AI, архитектур, аюулгүй байдал, production бэлэн байдал
- Горим: **strict read-only** (runtime код, dependency, `public/data`, config, Git түүх өөрчлөгдөөгүй; зөвхөн энэ хавтас дахь баримт бичиг үүссэн)

---

## 1. Дүгнэлт (нэг догол мөрөөр)

Энэ төсөл нь **хаяж шинээр эхлэх шаардлагагүй**. Инженерийн суурь (SRS, storage migration, merge, тест, өгөгдлийн pipeline, AI валидаци) нь сайн бодож хийгдсэн бөгөөд 499 тест, typecheck, production build, `data:validate` бүгд ногоон байна. Гэхдээ **бүтээгдэхүүн нь production-д бэлэн биш**: Монгол орчуулгын хүний хяналт 0%, ханзны утгын 11,720 мөр бүгд хянагдаагүй, сонсгол 0, уншлага 20 (түвшин бүрт 4, эх бүрт ердөө 2 асуулт), AI backend нь deploy хийгддэг зорилтод (GitHub Pages) огт байхгүй, auth/sync endpoint байхгүй, dependency-д 2 critical + 2 high advisory байна.

Хамгийн чухал ялгаа: **код ажиллаж байна, гэхдээ сургалтын бүтээгдэхүүн ажиллахгүй байна.** Дараагийн хөрөнгө оруулалт нь шинэ хуудас, шинэ товч биш — **контентын хяналт, сонсгол/уншлага, deploy бодит байдал, аюулгүй байдал** руу явах ёстой.

---

## 2. Хэмжсэн баримт (баталгаажсан)

| Шалгуур | Үр дүн | Нотолгоо |
|---|---|---|
| Typecheck | exit **0** | `node node_modules/typescript/bin/tsc -b --noEmit` → `logs/master-audit/typecheck.log` |
| Unit тест | **499 / 499**, 31 файл | `node node_modules/vitest/vitest.mjs run` → `logs/master-audit/vitest.log` |
| Production build | exit **0**, `index` 475.93 kB (gzip 152.44 kB) | `node node_modules/vite/bin/vite.js build` → `logs/master-audit/build.log` |
| `data:validate` | exit **0**, 0 алдаа, 0 анхааруулга | `logs/master-audit/validate.log` |
| `data:review:check` (release gate) | exit **1** — 0/11,720 хянагдсан | `logs/master-audit/review-check.log` |
| `/api/health` | **200** `{ok:true, ai:"configured"}` | `logs/master-audit/server.log` |
| `/api/auth/login`, `/api/sync`, `/api/admin/overview` | **404** | мөн адил |
| AI live (N5, 2 асуулт) | **503** `unavailable` — бодит асуулт авч чадсангүй | `logs/master-audit/ai-live.json` |
| `npm audit` | **6** эмзэг байдал: 2 critical, 2 high, 1 moderate, 1 low | `npm audit --json` |
| Deploy хийгдсэн сайт | Уншлага **8**, ханз **2,686** — репогийн одоогийн 20 / 2,794 биш | https://ariukagiintuvshoo.github.io/japanese/ |

Эдгээр нь **ажиллуулсан командын бодит exit code**; ажиллуулаагүй зүйлийг PASS гэж бичээгүй.

---

## 3. Хамгийн чухал 10 олдвор

| # | Severity | Олдвор | Нөлөө | Нотолгоо |
|---|---|---|---|---|
| 1 | **P0** | AI backend production-д байхгүй | Deploy нь GitHub Pages (static). `api/exam/generate.ts` ажиллуулах host config (`vercel.json`) байхгүй → deploy дээр `/api/*` 404. AI бүхэлдээ үхсэн. | `.github/workflows/deploy.yml`, `vercel.json` байхгүй, `src/lib/api.ts:39` |
| 2 | **P0** | Монгол орчуулгын хяналт 0% | 10,461 үг бүгд `auto`/`draft`; 11,720 ханзны холбоос үг хянагдаагүй; `data:review:check` = 1. Хэрэглэгч алдаатай утгыг «зөв» гэж сурна. | `public/data/index/meta.json`, `content/mn/reviews.json`, `phase37-review-summary.md` |
| 3 | **P0** | Ханзны утгын баталгаажсан алдаа | `花火 → цэнхэр`, `円 → дугуй, юань`, `高速 → хурдан хөдөлгүүр`, `冊 → ном` гэх мэт 8 P0 алдаа аль хэдийн баримтлагдсан. | `phase37-review-summary.md` §Main result |
| 4 | **P0** | Сонсгол 0, уншлага хэт нимгэн | `content/listening.json` = `[]`; уншлага 20 (түвшин бүрт 4), эх бүрт дунджаар **2.0 асуулт**. JLPT-ийн унших/сонсох чадвар бүрэн сурагдахгүй. | `content/listening.json`, `content/reading.json` |
| 5 | **P0** | Auth / cloud sync байхгүй | `ACCOUNT_BACKEND_AVAILABLE = false`; серверт `/api/auth/*`, `/api/sync*` байхгүй (404). Хэрэглэгчийн ахиц зөвхөн нэг browser-ийн localStorage-д. | `src/lib/api.ts:16`, `server/index.mjs`, 404 хэмжилт |
| 6 | **P1** | Dependency эмзэг байдал | 2 critical (vitest, tinypool) + 2 high. `ws` (high) нь **runtime** dependency `@google/genai`-ээр ордог. | `npm audit --json` |
| 7 | **P1** | Deploy build хуучирсан | Production дээр 2,686 ханз / 8 уншлага; репод 2,794 / 20. Main-д merge хийгдээгүй ажил байна. | deploy сайтын текст vs `meta.json` |
| 8 | **P1** | AI чанар батлагдаагүй | Бүтцийн валидаци байгаа ч бодит Gemini гаралтыг хүн үнэлээгүй; өнөөдрийн оролдлого 503. | `docs/ai-question-quality-audit.md`, `logs/master-audit/ai-live.json` |
| 9 | **P1** | Furigana 16.1% дутуу, 30.7% үг жишээгүй | 2,170/13,718 жишээ өгүүлбэрт фуригана байхгүй; 3,216 үг жишээгүй. | `data:audit` гаралт |
| 10 | **P2** | Баримт бичиг кодоосоо хоцорсон | `docs/roadmap-phase-2-7.md` PWA/curriculum/өдрийн план байхгүй, ханз 2,686 гэж бичсэн — бодит байдал өөр. | roadmap §0 vs `meta.json`, `src/main.tsx` |

---

## 4. Чиглэлийн үнэлгээ

| Чиглэл | Оноо | Тайлбар |
|---|---:|---|
| Инженерийн суурь | 8.0 / 10 | SRS, storage migration, merge, тест, pipeline — сайн |
| Сургалтын үндсэн хөдөлгүүр | 7.0 / 10 | SRS + quiz + алдааны дэвтэр + өдрийн план ажилладаг |
| Контентын бүтэц | 6.5 / 10 | 10,461 үг, 2,794 ханз, 526 дүрэм — хэмжээ сайн |
| Контентын чанар (хяналт) | **3.0 / 10** | curated 0%, хяналтын gate улаан, баталгаажсан алдаа байна |
| Монгол орчуулга | **3.0 / 10** | Бүгд machine/derived; хүний review 0 |
| Уншлага | 3.5 / 10 | 20 эх, 2 асуулт — дасгалд хангалтгүй |
| Сонсгол / дуудлага | **1.0 / 10** | Контент 0, зөвхөн TTS |
| AI боломж | 5.0 / 10 | Сайн prompt/валидаци; deploy, чанар, зардлын хяналт дутуу |
| Backend / Cloud | **2.0 / 10** | Зөвхөн 2 endpoint; auth/sync/DB байхгүй |
| Аюулгүй байдал | 5.5 / 10 | Секрет зөв, XSS-ийн ул мөргүй; dependency + auth дутмаг |
| Production readiness | **2.5 / 10** | Stale deploy, AI 404, backup/sync байхгүй, branch protection тодорхойгүй |

**Нийт (бүтээгдэхүүний бэлэн байдал): 52 / 100.** Энэ нь кодын чанарын оноо биш — бүтээгдэхүүн хэрэглэгчид өгч болох эсэхийн оноо.

---

## 5. Юу хийхгүй байх нь чухал (Phase 0-ийн шийдвэр)

Дараах зүйлсийг **одоо хийхгүй**:

1. Next.js эсвэл өөр framework рүү шилжүүлэх — хэмжигдэх хэрэгцээ байхгүй, 499 тест болон SPA архитектурыг үрэх эрсдэлтэй.
2. Шинэ хуудас, шинэ тоглоом, шинэ badge нэмэх — сургалтын чанарыг нэг ч хувиар нэмэхгүй.
3. `public/data`-г гараар засах — pipeline (`scripts/build-data.mjs`) болон review gate-ийг тойрохыг хориглоно.
4. Хянагдаагүй контентыг `curated` болгож «сайжруулах» — энэ нь хуурамч чанар.
5. Лицензгүй аудио/YouTube-ийг хуулж сонсголын сан бүрдүүлэх.
6. PR #18-ыг шалгалгүй шууд merge хийх (гэхдээ dependency advisory-г хойшлуулахгүй).

---

## 6. Эхний хийх ажил (зөвлөмж, зөвшөөрөл хүлээж байна)

**Phase 1 — Release truth & safety (1 долоо хоног, P0):**

1. `vercel.json` (эсвэл шийдсэн host) нэмж AI endpoint-ыг deploy-д бодитоор ажиллуулах — эсвэл AI-г production-оос түр хааж, UI-д «local/offline» гэж тодорхой харуулах.
2. Dependency-г шинэчлэх: `vite ≥ 7.3.8`, vitest-ийг PR #18-ын дагуу, `ws`-ийг `npm audit fix`-ээр (runtime, high).
3. `data:review:check`-ийг CI-д оруулж, merge блоклогч болгох (одоо зөвхөн гараар ажилладаг).
4. `docs/roadmap-phase-2-7.md`-г бодит кодоор шинэчлэх (PWA, curriculum, 2,794 ханз, 20 уншлага).
5. Production deploy-ийг одоогийн branch-тай синк хийх (main-д merge хийх шийдвэр).

Дэлгэрэнгүй: `MASTER-ROADMAP.md`, `FINAL-READINESS-REPORT.md`, `ACCEPTANCE-CRITERIA.md`.
