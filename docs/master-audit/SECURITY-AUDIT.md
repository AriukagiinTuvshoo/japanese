# Security Audit

Огноо: 2026-12-03 · Хамрах хүрээ: dependency, секрет, XSS/injection, auth/authz, API abuse, өгөгдлийн хамгаалалт, deploy.
**Анхаар:** энэ нь penetration test биш. Доорх нь код уншилт, `npm audit`, локал endpoint хэмжилт.

---

## 1. Эерэг тал (баталгаажсан)

| # | Зүйл | Нотолгоо |
|---|---|---|
| S1 | Gemini түлхүүр клиент талд байхгүй | Зөвхөн `server/generate.ts` `process.env.GEMINI_API_KEY`; `src/`-д `GEMINI` гэсэн утга байхгүй |
| S2 | `.env` gitignore-той, tracked биш | `.gitignore:11`, `git ls-files .env` → matchгүй |
| S3 | `.env.example` л commit хийгддог | `.gitignore` `!.env.example` |
| S4 | `innerHTML`/`dangerouslySetInnerHTML`/`eval(` — 0 | `grep -rn` `src/` → хоосон |
| S5 | Same-origin шалгалт AI endpoint дээр | `api/exam/generate.ts:55-58`; 7 тест |
| S6 | IP-г зөвхөн итгэмжлэгдсэн proxy-оос | `TRUSTED_PROXY_HOPS` анхдагч 0; 12 тест, spoofed XFF тест |
| S7 | Алдаанд key/стек/URL задруулахгүй | `classifyUpstream()`, `catch {}` → `internal` |
| S8 | Body cap 8 KB, count ≤20, whitelist | `AI_LIMITS`, `normalizeAiRequest` |
| S9 | Хэрэглэгчийн өгөгдөл schema-аар нормчлогдоно | `storage.ts` `normalizeDoc` (XSS payload нь текст болж хадгалагдана) |
| S10 | Rate limit store нь fail-open биш, instance-local fallback | `ResilientRateStore` |

---

## 2. Эмзэг байдал ба эрсдэл

### SEC-01 · Dependency advisory — **P1**

`npm audit` (2026-12-03): **6** — critical 2, high 2, moderate 1, low 1.

| Package | Severity | Direct | Хамгийн бага засвар |
|---|---|---|---|
| `vitest` | critical | тийм (dev) | 5.1.2 (major) — эсвэл PR #18-ийн 4.1.12, дараа нь дахин шалгах |
| `tinypool` | critical | үгүй | vitest-тэй хамт |
| `vite` | high | тийм (dev) | **7.3.8 (non-major)** |
| `ws` | **high** | үгүй — `@google/genai → ws@8.22.1` | `npm audit fix` |
| `@vitest/mocker` | moderate | үгүй | vitest |
| `esbuild` | low | үгүй | vite |

**Яагаад чухал:** `ws` нь **production bundle-ийн dependency** (`@google/genai` серверт ажиллана). Advisory: memory exhaustion DoS (CVSS 7.5). AI endpoint-ыг гадны хүн дуудаж чадах тул онолын хувьд DoS боломжтой.
**Шийдэл:** `vite 7.3.8`, PR #18 merge (шалгасны дараа), `npm audit fix`; CI-д `npm audit --audit-level=high` (production deps).
**Acceptance:** `npm audit --omit=dev` → 0 high/critical.

### SEC-02 · Auth байхгүй — **P0 (production-д)**

- Бүх хэрэглэгчийн өгөгдөл нэг browser-ийн localStorage-д; серверт хэрэглэгч гэсэн ойлголт байхгүй.
- Admin UI (`/admin`) нь ямар ч нэвтрэлтгүй нээгддэг (`src/App.tsx` route).
- Endpoint байхгүй тул одоо өгөгдөл задрахгүй, гэхдээ Phase 5-д auth нэмэхдээ **admin эрхийг сервер талд** шалгах ёстой.

**Шийдэл:** session/token auth + role; admin route-д `role === "admin"` сервер шалгалт; клиент талын шалгалт хэзээ ч хангалтгүй.
**Acceptance:** admin endpoint нь энгийн хэрэглэгчид 403; токенгүй 401; тестээр батална.

### SEC-03 · Cloud sync байхгүй тул өгөгдлийн алдагдал — **P1**

- localStorage нь browser-ийн цэвэрлэлт, private mode, iOS-ийн 7 хоногийн бодлого, quota-д өртөмтгий.
- Автомат нөөцлөлт байхгүй; зөвхөн гараар JSON export.
- **Хэрэглэгчийн өгөгдөл** (SRS, 6 сарын ахиц) нь сэргээх боломжгүй алдагдаж болно.

**Шийдэл:** Phase 1-д IndexedDB snapshot + долоо хоногийн сануулга; Phase 5-д cloud backup.
**Acceptance:** localStorage устсан ч сүүлийн snapshot-оос сэргээнэ (тест).

### SEC-04 · Content-Security-Policy байхгүй — **P2**

- `index.html`-д CSP meta байхгүй; GitHub Pages нь custom header өгөх боломжгүй.
- Гадны Google Fonts (4 фонт) ачаалагдана — гуравдагч талын гаралт.
- React нь escape хийдэг тул XSS-ийн шууд зам байхгүй (S4), гэхдээ defense-in-depth дутуу.

**Шийдэл:** фонтыг self-host хийж, `<meta http-equiv="Content-Security-Policy">`-ээр `script-src 'self'` (Vite-ийн inline-ийг зөвшөөрөх тохируулгатай) тодорхойлох; эсвэл Cloudflare Pages руу шилжиж header өгөх.
**Acceptance:** CSP тайланд `unsafe-eval` байхгүй; фонт локал.

### SEC-05 · Rate limit нь зөвхөн AI-д, зөвхөн IP-д — **P1**

- Auth/sync байхгүй тул тэдгээрт хязгаар байхгүй (ирээдүйд заавал).
- AI-д 8/10 мин/IP; shared store тохируулаагүй бол instance-local.
- Өдрийн глобал хязгаар байхгүй → зардал хяналтгүй (AI-03).

**Шийдэл:** `RATE_LIMIT_REDIS_URL/TOKEN` production-д; өдрийн глобал counter; auth ирсний дараа per-user.
**Acceptance:** олон instance-тэй орчинд нийт квот хэтрэхгүй (тест/хэмжилт).

### SEC-06 · Branch protection / CI enforcement — **unverified → P1**

- `main` дээр branch protection идэвхтэй эсэхийг энэ орчноос баталгаажуулж чадсангүй (GitHub API/`gh` ашиглах эрх байхгүй).
- Хэрэглэгчийн өмнөх аудит «Идэвхгүй» гэж бичсэн — хэрэв тийм бол шууд `main` руу push хийх, CI тойрох боломжтой.
- `data:review:check`, `npm audit` CI-д ороогүй.

**Шийдэл:** `main`-д required checks (`quality-gate`), 1 review, force-push хориглох; `data:review:check` нэмэх.
**Acceptance:** CI улаан үед merge боломжгүй (GitHub UI дээр баталгаажуулна).

### SEC-07 · Admin import нь хязгааргүй JSON — **P2 (endpoint ирэхэд)**

- `Admin.tsx` `Import` нь дурын JSON массив илгээдэг; сервер endpoint байхгүй тул одоо эрсдэлгүй.
- Phase 5-д endpoint нэмэхдээ: хэмжээ хязгаар, schema, `source`/`license` заавал, admin role.

**Acceptance:** 1 MB-ээс том import 413; schema буруу 400; admin биш 403.

### SEC-08 · Секретийн эргэлт (rotation) — **P2**

- `.env`-д `GEMINI_API_KEY` байгаа (утгыг энэ аудит уншаагүй/бичээгүй).
- Түлхүүр хэзээ ч commit хийгдээгүй (S2), гэхдээ **rotation бодлого** байхгүй; хэрэв түлхүүр алдагдсан бол илрүүлэх арга байхгүй.

**Шийдэл:** 90 хоногийн rotation; Google Cloud-д түлхүүрийн хязгаарлалт; зардлын alert.
**Acceptance:** түлхүүр солих процесс бичигдсэн, туршигдсан.

---

## 3. Хувийн мэдээлэл (privacy)

- Одоо ямар ч PII серверт хадгалагдахгүй — энэ нь **давуу тал**.
- Phase 5-д auth нэмэхдээ: email, нэр, сургалтын түүх хадгална → GDPR-маягийн бодлого, устгах эрх, экспорт шаардна.
- AI prompt-д хэрэглэгчийн алдсан үгс (`focus`) ордог — гуравдагч талд (Google) илгээгдэнэ. Үүнийг privacy бодлогод тодорхой бичих ёстой.

---

## 4. Хамгаалалтын эрэмбэ

| # | Ажил | Severity | Хэмжээ |
|---|---|---|---|
| 1 | `vite` 7.3.8 + `npm audit fix` (ws) | P1 | жижиг |
| 2 | PR #18-ыг шалгаж merge, дараа нь audit дахин | P1 | жижиг |
| 3 | `data:review:check` + `npm audit` CI-д | P1 | жижиг |
| 4 | Автомат локал нөөцлөлт (IndexedDB) | P1 | дунд |
| 5 | Branch protection + required checks | P1 | жижиг (GitHub UI) |
| 6 | Фонт self-host + CSP | P2 | дунд |
| 7 | Auth + admin role (Phase 5) | P0 (production) | том |
| 8 | Өдрийн зардлын хязгаар + Redis | P1 | дунд |

**Дүгнэлт:** одоогийн кодын аюулгүй байдал нь «секрет зөв, XSS-гүй, API-д эхний хамгаалалттай» түвшинд сайн. Гол эрсдэл нь **dependency**, **auth байхгүй**, **нөөцлөлт байхгүй**, **CI enforcement**.
