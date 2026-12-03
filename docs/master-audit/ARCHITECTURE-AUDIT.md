# Architecture Audit

Огноо: 2026-12-03 · HEAD `f069489` · Бүх дүгнэлт кодын бодит мөрөөр баталгаажсан.

---

## 1. Одоогийн архитектур (хэмжсэн)

```
Browser (React 19 SPA, hash router)
  ├─ src/pages/*            28 хуудас (route-level dynamic import alternative)
  ├─ src/lib/store.tsx      localStorage Doc (единственный эх сурвалж)
  │    └─ storage.ts        schema v6, migration, backup, merge
  ├─ src/lib/data.ts        fetch public/data/*.json (түвшин тус бүрээр)
  ├─ public/sw.js           PWA cache (shell + data), production only
  └─ /api/*                 → Vite dev proxy → server/index.mjs (8787)

server/index.mjs            зөвхөн: GET /api/health, POST /api/exam/generate
api/exam/generate.ts        Vercel-style handler (sameOrigin + rate limit)
server/generate.ts          Gemini 3.8 Flash + бүтцийн валидаци
```

Хостинг: GitHub Pages (static). API function-ийг ажиллуулах host config байхгүй (`vercel.json`/`netlify.toml` үгүй).

---

## 2. Хүчтэй талууд (хадгалах ёстой)

| # | Зүйл | Нотолгоо | Яагаад чухал |
|---|---|---|---|
| A1 | `Doc` нэг баримт + тодорхой migration | `src/lib/storage.ts` `MIGRATIONS`, `SCHEMA_VERSION` | Хуучин хэрэглэгчийн ахиц эвдрэхгүй |
| A2 | Гэмтсэн/future өгөгдлийг чимээгүй дарж бичихгүй | `readDoc()` `corrupt`/`future`, backup key | Өгөгдөл алдагдах эрсдэл бага |
| A3 | Хоёр табын merge нь commutative/idempotent | `mergeDocs()` 90+ мөр, 20 тест | Олон таб, ирээдүйн sync-ийн суурь |
| A4 | Контентын pipeline + validator | `scripts/build-data.mjs`, `validate-data.mjs`, `audit-content.mjs` | Гараар засвар хийхээс сэргийлнэ |
| A5 | AI түлхүүр зөвхөн серверт | `server/generate.ts`, `.env` gitignore | Секрет алдагдахгүй |
| A6 | AI гаралтын бүтцийн валидаци | `src/lib/aiExam.ts` (client+server ижил) | 4 сонголт, давхардал, placeholder шалгана |
| A7 | Same-origin + IP rate limit + body cap | `api/exam/generate.ts` | CSRF, abuse-ийн эхний хамгаалалт |
| A8 | Rate limit-ийг shared store руу өргөтгөх боломж | `server/rateLimitStore.ts` (Upstash-compatible REST, atomic MULTI/EXEC) | Олон instance-ийн квот зөв |

Эдгээрийг дахин бичих шаардлагагүй.

---

## 3. Архитектурын гол дутагдал

### A-01 · Deploy зорилт ба backend зөрчилдөж байна — **P0**

- Deploy: `.github/workflows/deploy.yml:35-40` → `actions/upload-pages-artifact` (static `dist`).
- `api/exam/generate.ts` нь Node/Vercel function; `vercel.json` **байхгүй**.
- Хэмжилт: локал сервер дээр `/api/health` 200, `/api/admin/overview` 404, `/api/sync` 404, `/api/auth/login` 404.
- GitHub Pages дээр `/api/*` нь 404 HTML буцаана.

**Нөлөө:** production дээр AI, account, sync, admin — бүгд ажиллахгүй. Хэрэглэгч AI товч дарвал сүлжээний алдаа харна.
**Шийдэл:** нэг hosting шийдвэр гаргах — (a) Vercel/Cloudflare-д function-той deploy, эсвэл (b) AI-г production-д унтрааж UI-д тодорхой харуулах. Хоёрыг зэрэг хийхгүй.
**Хамаарал:** Phase 1; auth/sync-ийн шийдвэрээс өмнө.
**Acceptance:** production URL дээр `/api/health` 200, `/api/exam/generate` бодит асуулт буцаана; эсвэл AI UI бүрэн нуугдсан.

### A-02 · Auth / sync / admin endpoint байхгүй — **P0**

- `src/lib/api.ts:16` `ACCOUNT_BACKEND_AVAILABLE = false` — клиент өөрөө «backend байхгүй» гэж мэдэж байна.
- `src/lib/api.ts:80-110` бүх auth/sync/admin function байгаа ч серверт харгалзах route байхгүй.
- `src/pages/Admin.tsx:49` `api.adminOverview()` → 404 → ErrorBox.
- `src/components/AccountModal.tsx` «Локал-only» chip-тэй бөгөөд backup tab нь JSON export/import — энэ нь шударга, гэхдээ cloud sync биш.

**Нөлөө:** нэг төхөөрөмжөөс нөгөө рүү автомат шилжилт байхгүй; browser-ийн өгөгдөл уствал ахиц устана; админ контентын удирдлага ажиллахгүй.
**Шийдэл (Phase 5):** managed DB + session auth + rev-based sync endpoint; `mergeDocs`-ийг сервер талд дахин ашиглах (аль хэдийн commutative).
**Acceptance:** хоёр төхөөрөмж нэг аккаунтаар нэвтэрч, 30 секунд дотор ижил `doc` харна; conflict дээр алдагдал 0.

### A-03 · Дэлгэрэнгүй мэдээлэл (observability) байхгүй — **P1**

- Серверт structured log, request id, error tracking байхгүй; `catch {}` нь зөвхөн эелдэг мессеж буцаана (`api/exam/generate.ts:108-111`).
- Клиентэд `window.onerror`/Sentry төрлийн бүртгэл байхгүй.
- `health.ts` зөвхөн polling флаг; health poll нь `ACCOUNT_BACKEND_AVAILABLE=false` тул **огт ажиллахгүй** (`src/lib/store.tsx:185`).

**Нөлөө:** production дээр AI 503, sync conflict, storage quota зэрэг алдааг илрүүлэх, хэмжих арга байхгүй.
**Шийдэл:** серверт JSON log + `x-request-id`; клиентэд алдааны тоолуур (шинэ analytics service биш, эхлээд локал `activity`-д алдааны төрөл бүртгэх).
**Acceptance:** AI алдаа бүр `code`-той логлогдоно; 7 хоногийн дотор AI амжилт/алдааны харьцааг гараар гаргаж чадна.

### A-04 · Bundle бүтэц: нэг том entry + 1 MB search индекс — **P2**

- `dist/assets/index-*.js` 475.93 kB / gzip 152.44 kB; хуудас бүр тусдаа chunk (2–31 kB) — сайн.
- `public/data/index/search.json` **1.06 MB** нэг файл; `loadSearchIndex()` бүхэлд нь татна (`src/lib/data.ts:41`).
- `loadAllVocab()` 5 файл (≈6 MB) зэрэг татна — SRS/курс ачаалахад.

**Нөлөө:** удаан 4G дээр эхний search 1 MB; SRS анх ачаалахад 6 MB.
**Шийдэл:** search индексээ түвшин тус бүрээр хуваах эсвэл компресс (gzip/brotli) — GitHub Pages brotli өгдөггүй тул файлыг хуваах нь илүү бодитой.
**Acceptance:** эхний дэлгэц < 500 kB gzip; search эхний үр дүн < 2 s 4G дээр.

### A-05 · `private` төлөв localStorage-д, browser-ийн цэвэрлэлтэд өртөмтгий — **P1**

- Бүх ахиц `nd:doc:<uid>` (localStorage). Quota хамгаалалт байгаа (`classifyWriteError`) ч **нөөцлөлт автомат биш**.
- Export/import гараар (`AccountModal.BackupPanel`) — хэрэглэгч мартвал өгөгдөл устана.
- Safari/private mode-д localStorage цэвэрлэгдэх, iOS-д 7 хоногийн inactivity-д устдаг зан төлөв бий (browser-ийн бодлого).

**Нөлөө:** «миний 6 сарын ахиц алга болсон» — сургалтын бүтээгдэхүүнд хүлээн зөвшөөрөхгүй эрсдэл.
**Шийдэл:** долоо хоногт нэг удаа «нөөц тат» сануулга + IndexedDB-д автомат snapshot (localStorage-ийн хажууд, DB биш).
**Acceptance:** localStorage устсан ч сүүлийн snapshot-оос сэргээх боломжтой; тестээр батална.

### A-06 · `activity`/SRS-ийн цаг нь төхөөрөмжийн цагт тулгуурлана — **P2**

- `schedule(..., {now})`, `isDue(c)` нь `Date.now()`; цагийг урагшлуулбал бүх карт «due» болно, хойшлуулбал давталт алдагдана.
- `src/lib/srs.ts:98` `isDue` нь `Date.now()`-г шууд уншина.

**Нөлөө:** цагийн өөрчлөлтөөр SRS хуваарь гажина (хэрэглэгчийн алдаа, эсвэл DST).
**Шийдэл:** сервертэй sync хийх үед серверийн цагийг эталон болгох; одоо байгаа `now` параметрийг UI-д нэгтгэх.
**Acceptance:** цаг 24 цаг урагшлуулсан ч due картын тоо хязгаарлагдсан (өдрийн дээд хязгаар) байна.

---

## 4. Давхардал ба «нэг эх сурвалж» шалгалт

| Талбар | Эх сурвалж | Давхардал байгаа эсэх |
|---|---|---|
| SRS хуваарь | `src/lib/srs.ts` | Үгүй — зөв |
| Статистик | `src/lib/stats.ts` | Үгүй — Home/Quiz/Progress бүгд `stats.ts` (Phase 2.2-д зассан) |
| Quiz төрөл | `src/lib/quizKind.ts` | Үгүй — тогтвортой id, legacy mapping |
| Өдрийн төлөвлөгөө | `src/lib/plan.ts` + `today.ts` | Хэсэгчилсэн — `Course.tsx` өөр тооцоо хийдэг эсэхийг Phase 1-д шалгах |
| Контентын тоо | `meta.json` vs `i18n.ts` hardcode | **Тийм** — `2,686 ханз` гэж хатуу бичсэн (`i18n.ts:22, 122, 675, 773`) |
| Контентын тоо | `meta.json` vs `docs/*` | **Тийм** — roadmap 2,686 / 8 уншлага |

**P2 bug:** onboarding болон placement тайлбар дээр «2,686 ханз» гэж харуулна; бодит 2,794. Хэрэглэгчид буруу тоо.

---

## 5. Архитектурын шийдвэрийн үнэлгээ

| Шийдвэр | Үнэлгээ | Тайлбар |
|---|---|---|
| SPA + hash router | ✅ зөв | SEO шаардлагагүй сургалтын апп; static host хямд |
| Static JSON контент | ✅ зөв | 13 MB, cache-first SW; DB шаардлагагүй |
| localStorage Doc | ⚠️ хүлээн зөвшөөрөх | offline-first-д зөв, гэхдээ backup/sync заавал |
| Node function (`api/exam`) | ⚠️ зөрчил | Pages дээр ажиллахгүй — host шийдвэр хэрэгтэй |
| Gemini 3.8 Flash | ✅ боломжтой | Зардал бага, JSON schema; чанар хүний хяналт шаардна |
| Tailwind 4 + design token | ✅ зөв | Токен өөрчлөх шаардлагагүй |
| Тест: Node unit | ✅ сайн | Browser E2E дутуу |

---

## 6. Дүгнэлт

Архитектур нь **энгийн, ойлгомжтой, өргөтгөх боломжтой**. Гол асуудал нь архитектурын буруу сонголт биш — **дутуу гүйцээгдсэн давхаргууд** (deploy, auth, observability) ба **өгөгдлийн чанар**. Next.js рүү шилжих хэмжигдэх шалтгаан байхгүй; одоогийн SPA дээр Phase 1–5-ыг хийх нь хамгийн бага эрсдэлтэй.
