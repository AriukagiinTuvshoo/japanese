# Repository Baseline

Огноо: 2026-12-03 · Хэмжилтийн команд бүрийн exit code хамт бичигдсэн.

---

## 1. Git төлөв

| Зүйл | Утга |
|---|---|
| Branch | `freebuff/role-you-are-a-principal-engineer-product-lead-jap-87d45292-7f30-4486-b9e3-0c284d722511` |
| HEAD | `f0694899a496011ff17f59e3d48d18190635e046` |
| HEAD огноо | 2026-12-02 |
| Origin | `https://github.com/AriukagiinTuvshoo/japanese.git` |
| Upstream | ижил branch, `origin/...` — ahead/behind **0** |
| `origin/main` | `9f10d34` (2026-11-09) |
| Branch vs main | **2 commit ahead, 0 behind** |
| Working tree | `M src/components/Shell.tsx` (r21 sidebar), untracked: `design-r7-home-mobile.png`, `design-r10-book-cover.png` |
| Diff vs main | 117 файл, +241,987 / −6,653 мөр (ихэнх нь `public/data` ба контент) |

**Дүгнэлт:** production (main) болон хөгжүүлж буй branch хоёрын хооронд том зөрүү байна. Сүүлийн 2 commit (өдрийн хичээл, ном/PDF, mobile UX) production-д ороогүй.

---

## 2. Production deploy ба бодит байдал

- Deploy: `.github/workflows/deploy.yml` → `main` push дээр `npm ci` → `data:validate` → `data:audit` → `vitest` → `build` → GitHub Pages.
- Host config: `vercel.json`, `netlify.toml`, `static.json` — **байхгүй**.
- Deploy хийгдсэн сайт (2026-12-03): https://ariukagiintuvshoo.github.io/japanese/
  - «Уншлага · Сонсгол **8 · 0**» гэж харуулна.
  - Onboarding дээр «**2,686** ханз» гэж харуулна.
- Одоогийн репо: уншлага **20**, ханз **2,794**, сонсгол **0**.

**Эрсдэл (P1):** хэрэглэгчийн харж буй бүтээгдэхүүн нь репогийн одоогийн төлөвөөс хоцорсон. Мөн `api/exam/generate.ts` нь GitHub Pages дээр ажиллах боломжгүй (static hosting) тул deploy дээр AI 404.

---

## 3. Нээлттэй PR #18

| Зүйл | Утга |
|---|---|
| Гарчиг | `fix: upgrade vulnerable test and build tools` |
| Head | `e289233459d406357c14b1ab1cfb749146423f96` (`codex/patch-japanese-test-toolchain`) |
| Merge ref | `acf1437e8525792b425ffda43b17fe662640cfbc` |
| Өөрчлөлт | `package.json`: `vite 7.3.2 → 7.3.8`, `vitest ^3.2.7 → ^4.1.12`; `package-lock.json` 562 мөр |
| Main-д нэгдсэн эсэх | **үгүй** |

Тэмдэглэл: `npm audit` одоо vitest-д `5.1.2` (semver-major) санал болгож байна. PR #18 нь `4.1.12` руу гаргасан тул merge хийсний дараа `npm audit` дахин хийж, үлдсэн advisory байгаа эсэхийг шалгах шаардлагатай.

---

## 4. Dependency ба advisory (2026-12-03)

`npm audit --json`:

| Package | Severity | Direct | Зам | Fix |
|---|---|---|---|---|
| `vitest` | **critical** | тийм (dev) | — | 5.1.2 (major) |
| `tinypool` | **critical** | үгүй | vitest | 5.1.2 |
| `vite` | **high** | тийм (dev) | — | **7.3.8 (non-major)** |
| `ws` | **high** | үгүй | **`@google/genai` → `ws@8.22.1`** | боломжтой |
| `@vitest/mocker` | moderate | үгүй | vitest | 5.1.2 |
| `esbuild` | low | үгүй | vite | боломжтой |

Нийт: **6** (info 0, low 1, moderate 1, high 2, critical 2).

Анхаарах: `ws` нь **production dependency** (`@google/genai`-ээр) тул build-ийн dev advisory-гаас илүү жинтэй — advisory нь `ws >=8.0.0 <8.23.0` (memory exhaustion DoS). Одоогийн `8.22.1`.

---

## 5. Ажиллуулсан шалгалт

| Команд | Exit | Үр дүн |
|---|---:|---|
| `tsc -b --noEmit` | 0 | алдаа 0 |
| `vitest run` | 0 | **31 файл, 499 тест** |
| `vite build` | 0 | 114 module; `index` 475.93 kB / gzip 152.44 kB |
| `scripts/validate-data.mjs` | 0 | 0 алдаа, 0 анхааруулга |
| `scripts/audit-content.mjs` | 0 | бүтцийн шалгалт цэвэр (radical/ruby/meta) |
| `scripts/review-mn.mjs check` | **1** | 0 / 11,720 хянагдсан — release gate улаан |
| `node server/index.mjs` + curl | 0 | health 200; auth/sync/admin **404** |
| AI live (N5 ×2) | 0 (curl) | **503 `unavailable`** — асуулт үүсээгүй |

Тестийн бүрхүүл (сонгомол): storage 20+, srs 12, study 24, quizKind 17, deletions 40, flashcard 22, stroke 17, examSession 8, aiExam 6, server/generate 34, api/exam 4, rateLimit 6, origin 7, clientIp 12, mn-review 7.

**Тестийн хязгаар:** бүгд Node орчин дахь unit/интеграци тест. Browser E2E, visual regression, accessibility, load test **байхгүй**.

---

## 6. CI workflow-ууд

| Workflow | Trigger | Алхам |
|---|---|---|
| `quality-gate.yml` | PR→main, push main/`codex/**` | npm ci → typecheck → test → test:routes → data:validate → build → test:smoke |
| `deploy.yml` | push main | npm ci → data:validate → data:audit → vitest → build → Pages deploy |

Ажиглалт:
- `data:review:check` (release gate) CI-д **ораагүй** — хяналтгүй контент merge хийгдэх боломжтой.
- `npm audit` CI-д **ораагүй**.
- `test:routes`, `test:smoke` нь build хийсэн `dist` дээр ажиллана (сервер шаардлагагүй).
- Branch protection: tool-оор баталгаажуулах боломжгүй — **unverified**.

---

## 7. Баримт бичгийн drift (кодоос хэмжсэн)

| Баримт | Бичсэн | Бодит (2026-12-03) |
|---|---|---|
| `docs/roadmap-phase-2-7.md` §0 | PWA **байхгүй** | `public/manifest.webmanifest`, `public/sw.js`, `src/main.tsx` бүртгэл — **байна** |
| мөн | Curriculum **0** | `content/curriculum.json` — **5** план |
| мөн | Өдрийн план байхгүй | `src/pages/Today.tsx`, `Plan.tsx`, `src/lib/plan.ts` — **байна** |
| мөн | Ханз **2,686** | **2,794** |
| мөн | Унших эх **8** | **20** |
| мөн | `index` bundle 415 kB / 134 kB gzip | **475.93 / 152.44 kB** |
| `phase38-review-workflow.md` §6 | `data:validate` exit 1, 2 алдаа | **exit 0**, 0 алдаа (meta зассан) |
| `docs/jlpt-exam-audit.md` §4 | 251 тест | **499** |
| `README.md` | «сервер байвал синк хийнэ» | Sync endpoint **байхгүй** |

**Дүгнэлт:** хуучин төлөвлөгөөг шууд үргэлжлүүлж болохгүй — эхлээд `MASTER-ROADMAP.md`-оор солих хэрэгтэй.

---

## 8. Repository бүтэц (хэмжсэн)

```
src/pages      28 хуудас
src/components 14 компонент
src/lib        44 модуль (27 тест файлтай)
server/        7 модуль (generate, rateLimit, rateLimitStore, clientIp, origin)
api/exam/      generate.ts + test
scripts/       pipeline (fetch/build/validate/audit/review/furigana/radicals/links)
content/       3.1 MB (reading, listening, curriculum, mn/*, en/*)
public/data/   13 MB (5 түвшин × vocab/kanji/grammar/strokes + index)
docs/          6 баримт (энэ audit-аас өмнө)
```

`public/data/index/search.json` — **1.06 MB**, нэг файлд бүх хайлтын индекс.
`public/data/index/meta.json` — 4 эх сурвалж, SHA-256, `builtAt` 2026-11-24.
