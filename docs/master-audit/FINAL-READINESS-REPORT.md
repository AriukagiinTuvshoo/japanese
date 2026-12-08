# Final Readiness Report

Огноо: 2026-12-03 · Phase 0-ийн эцсийн дүгнэлт · HEAD `f069489` · Strict read-only audit (runtime код, dependency, `public/data`, Git түүх өөрчлөөгүй).

---

## 1. Шийдвэр

| Асуулт | Хариу |
|---|---|
| Төслийг хөгжүүлэх боломжтой юу? | **Тийм** — суурь нь хаяж шинээр эхлэх шаардлагагүй |
| Одоо production-д гаргаж болох уу? | **Үгүй (NO-GO)** |
| Одоо хэрэглэгчдэд («beta») өгч болох уу? | **Хязгаарлалттай тийм** — зөвхөн «контент хянагдаагүй, локал-only, AI/сонсголгүй» гэж тодорхой зарласан тохиолдолд |
| Дараагийн 1 долоо хоногт юу хийх вэ? | Phase 1: dependency, CI gate, deploy/AI шийдэл, admin UX, тоо/README, merge, backups, branch protection |

**Гол шалтгаан (NO-GO):**
1. Монгол орчуулгын хяналт **0%**, release gate `data:review:check` = **1**; 8 баталгаажсан утгын алдаа.
2. Production дээр AI/account/sync/admin **404** (static Pages, function host байхгүй).
3. Сонсгол **0**, уншлага 20 (2 асуулт/эх) — JLPT-ийн 2/4 ур чадвар сурагдахгүй.
4. `npm audit`: 2 critical + 2 high; `ws` нь **runtime** dependency.
5. Cloud sync/backup байхгүй — өгөгдлийн алдагдал хүлээн зөвшөөрөхгүй эрсдэл.

---

## 2. Чиглэл тус бүрийн дүгнэлт

| Чиглэл | Оноо | Бэлэн байдал | Гол нотолгоо |
|---|---:|---|---|
| Техникийн суурь | 8.0/10 | ✅ | 499 тест, typecheck/build 0 |
| Сургалтын хөдөлгүүр | 7.0/10 | ✅ | SRS, quiz, план, алдааны дэвтэр |
| Контентын бүтэц | 6.5/10 | ✅ | 10,461 үг, 2,794 ханз, 526 дүрэм |
| **Контентын чанар** | **3.0/10** | ❌ | curated 0%, gate 1, P0 алдаа |
| **Монгол орчуулга** | **3.0/10** | ❌ | review 0/11,720 |
| Уншлага | 3.5/10 | ⚠️ | 20 эх, 2 асуулт |
| **Сонсгол/яриа** | **1.0/10** | ❌ | 0 хичээл, TTS only |
| AI боломж | 5.0/10 | ⚠️ | Сайн код; deploy 404, live 503, чанар батлагдаагүй |
| **Backend/Cloud** | **2.0/10** | ❌ | 2 endpoint; auth/sync/DB 0 |
| Аюулгүй байдал | 5.5/10 | ⚠️ | Секрет зөв, XSS 0; advisory + auth дутуу |
| **Production readiness** | **2.5/10** | ❌ | Stale deploy, gate улаан, backup 0 |
| **Нийт** | **52/100** | **NO-GO** | — |

---

## 3. Баталгаажсан эерэг зүйл (хадгалах)

1. **SRS** — FSRS-ийн санаатай, deterministic, 12+ тест.
2. **Storage** — schema migration, corrupt/future хамгаалалт, backup, quota, 20+ тест.
3. **Merge** — commutative/idempotent, tombstone, 40 тест; ирээдүйн sync-ийн бэлэн суурь.
4. **Контентын pipeline** — build/validate/audit/review, hash-bound, «хуурамч curated» хориглосон.
5. **AI** — prompt, JSON schema, same-origin, rate limit, IP spoofing хамгаалалт, бүтцийн валидаци, 34+ тест.
6. **Phase 2.2-ийн засварууд** — quiz kind, mock exam давхар бүртгэл, weak stats — бүгд батлагдсан.
7. **Тестийн соёл** — 499 тест, 31 файл; CI quality gate.
8. **PWA** — manifest, SW, data cache (фонт л дутуу).
9. **Mobile sidebar (r21)** — 1440/1024/390 дээр тайралт 0, overflow 0 (commit хийгдээгүй).

Эдгээрийг дахин бичих, «сайжруулах» нь эрсдэлтэй бөгөөд шаардлагагүй.

---

## 4. Phase 0-ийн хязгаарлалт (шударга мэдэгдэл)

Энэ аудитэд дараах зүйлийг **хийгээгүй**:

| Хийгээгүй | Шалтгаан | Хэрхэн нөхөх |
|---|---|---|
| Бүх UI урсгалыг browser-оор дарах | read-only audit, цаг | Phase 1-д smoke + гараар 10 урсгал |
| Lighthouse / throttled 4G | хэмжилтийн хэрэгсэл ажиллуулаагүй | Phase 8 |
| Бодит Gemini дээж (100) | өнөөдрийн нэг оролдлого 503 | Phase 4, `npm run verify:ai` |
| 10,461 үг, 13,718 өгүүлбэрийг хүнээр унших | хэмжээ хэт том | Phase 2, түүврээр |
| Branch protection-ыг GitHub API-аар батах | эрх байхгүй | GitHub UI дээр гараар |
| Хоёр дахь хүний үнэлгээ (AI/контент) | хүн байхгүй | Phase 2/4 |
| Бодит iOS safe-area | төхөөрөмж байхгүй | Phase 8 |
| `gh` CLI-аар PR #18-ын checks | эрх байхгүй | GitHub UI |

**Мөн:** `npm audit`-ийн зарим advisory (vitest critical) нь dev-only; production runtime-д нөлөөгүй. Гэхдээ `ws` нь runtime — үүнийг тусад нь авч үзсэн.

---

## 5. Phase 0-ийн дараа яг юу хийх вэ (зөвшөөрөл хүлээж байна)

### Санал болгож буй эхний Phase: **Phase 1 — Release truth & safety**

**Хугацаа:** 5–7 ажлын өдөр. **Эрсдэл:** бага (шинэ боломж нэмэхгүй).

| Дараалал | Ажил | Файл | Шалгуур |
|---|---|---|---|
| 1 | `vite 7.3.8`, `npm audit fix` (ws) | `package.json`, `package-lock.json` | G-6 ногоон |
| 2 | PR #18-ыг шалгаж merge, дахин audit | — | vitest/vite advisory 0 эсвэл бичигдсэн үлдэгдэл |
| 3 | `data:review:check` + `npm audit` CI-д | `.github/workflows/quality-gate.yml` | gate ажиллана |
| 4 | Deploy шийдвэр: function host эсвэл AI нуух | `vercel.json` эсвэл UI | production health/AI эсвэл AI байхгүй |
| 5 | Admin UI-г CLI мессеж болгох | `src/pages/Admin.tsx` | ErrorBox биш |
| 6 | Hardcoded 2,686 → `meta` | `src/lib/i18n.ts` | UI = meta |
| 7 | README/roadmap sync | `README.md`, `docs/*` | drift 0 |
| 8 | main ↔ branch merge + deploy | — | deploy 20 уншлага / 2,794 ханз |
| 9 | IndexedDB snapshot | `src/lib/storage.ts` хажууд | localStorage устгасан ч сэргээнэ |
| 10 | Branch protection | GitHub UI | required check |

**Phase 1-ийн дараа:** Phase 2 (контент) эхэлнэ. **Хамгийн урт, хамгийн үнэ цэнэтэй ажил** — 8 P0 утга → N5–N3 review → фуригана/жишээ/дүрмийн холбоос.

### Юу хийхгүй (Phase 1-д ч, дараа ч)

- Next.js/шинэ framework.
- Шинэ хуудас/тоглоом/badge.
- `public/data`-г гараар засах.
- Хянагдаагүй контентыг `curated` болгох.
- Лицензгүй аудио.
- AI-г «албан ёсны JLPT» гэж нэрлэх.

---

## 6. Шийдвэр гаргахад хэрэгтэй 3 асуулт (хэрэглэгчид)

1. **Deploy:** AI-г production-д ажиллуулах уу (Vercel/Cloudflare function), эсвэл Phase 1–2-д AI-г нуух уу?
2. **Контентын хяналт:** хэн хянах вэ — та өөрөө, хөлсөлсөн хянагч, эсвэл AI+хүн хосолсон урсгал? (Энэ нь Phase 2-ийн хугацааг тодорхойлно.)
3. **Auth/sync:** Phase 5-ыг хүлээх үү, эсвэл «локал-only + нөөцлөлт»-ийг албан ёсны бүтээгдэхүүний байр суурь болгох уу?

Эдгээрт хариулсны дараа Phase 1-ийг эхлүүлж болно.

---

## 7. Хавсралт: энэ аудитын баримтууд

| Баримт | Агуулга |
|---|---|
| `EXECUTIVE-SUMMARY.md` | Дүгнэлт, 10 олдвор, оноо |
| `REPOSITORY-BASELINE.md` | Git, CI, dependency, шалгалтын exit code |
| `ARCHITECTURE-AUDIT.md` | Архитектур, 6 дутагдал, шийдвэрийн үнэлгээ |
| `FEATURE-BY-FEATURE-AUDIT.md` | 20 боломжийн implemented/actual/verified |
| `CONTENT-QUALITY-AUDIT.md` | Хэмжсэн тоо, 9 олдвор |
| `JAPANESE-LINGUISTIC-AUDIT.md` | Ruby, фуригана, 8 P0 утга, түвшний тохирол |
| `AI-AND-BACKEND-AUDIT.md` | Endpoint, prompt, live 503, 5 дутагдал |
| `SECURITY-AUDIT.md` | 6 advisory, auth, нөөцлөлт, CSP, CI |
| `PERFORMANCE-AND-MOBILE-AUDIT.md` | Bundle, 13 MB data, PWA, mobile хэмжилт |
| `COMPETITOR-RESEARCH.md` | Anki/WaniKani/Bunpro/Renshuu/Migii/Todaii |
| `BUGS-AND-MISSING-FEATURES.md` | 14 алдаа, 15 дутуу боломж, эрэмбэ |
| `DEVELOPMENT-OPPORTUNITIES.md` | 18 боломж, хөрөнгө оруулалтын эрэмбэ |
| `MASTER-ROADMAP.md` | Phase 1–9, хамаарал, gate |
| `ACCEPTANCE-CRITERIA.md` | Хэмжигдэх шалгуур |
| `FINAL-READINESS-REPORT.md` | Энэ баримт |

**Төгсгөл.** Phase 0 дууссан. Phase 1-ийн эхний багц 2026-12-03-нд эхэлсэн (доор).

---

## 8. Phase 1 — эхний багц (2026-12-03, хийгдсэн)

| # | Ажил | Төлөв | Нотолгоо |
|---|---|---|---|
| 1.1 | `vite 7.3.2 → 7.3.8` | ✅ | `node_modules/vite` 7.3.8; build 0 |
| 1.1b | `npm audit fix` (`ws` @google/genai) | ✅ | `npm audit --omit=dev` → **0** advisory |
| 1.1c | `vitest 3.2.7 → 5.1.2` | ✅ | audit **бүхэлдээ 0**; 510 тест ногоон |
| 1.2 | CI: `npm audit --omit=dev --audit-level=high` (blocking) | ✅ | `quality-gate.yml` |
| 1.2b | CI: `data:review:check` (informational) | ✅ | `continue-on-error: true`; Phase 2-д blocking |
| 1.4 | Admin UI: ErrorBox → CLI заавар | ✅ | `src/pages/Admin.tsx` эрт буцаалт |
| 1.5 | Hardcoded 2,686 → тоог хассан | ✅ | `src/lib/i18n.ts` 4 мөр |
| 1.6 | README/roadmap drift | ✅ | README sync мөр; roadmap banner + §0 засвар |
| 1.8 | IndexedDB автомат нөөц | ✅ | `src/lib/snapshot.ts` + 11 тест |

**Шалгалт (2026-12-03, энэ багцын дараа):** typecheck **0** · vitest **510/510 (32 файл)** · build **0** (`index` 477.39 kB / gzip 152.89) · `data:validate` **0** · `npm audit --omit=dev` **0**, бүх audit **0** · `data:review:check` **1** (хэвээр — Phase 2).

**Хийгдээгүй (шийдэл/эрх шаардна):**
- 1.3 Deploy шийдвэр (function host эсвэл AI нуух) — hosting сонголт хэрэгтэй.
- 1.7 main ↔ branch merge + deploy — push/merge зөвшөөрөл хэрэгтэй.
- 1.9 Branch protection — GitHub UI дээр гараар.
- Admin хуудас, onboarding текстийг **browser-оор хараагүй** (зөвхөн typecheck/build).

---

## 9. Бүтээгдэхүүний Phase 1–4 hardening — бодит төлөв (2026-12-08)

> Энэ хэсэг нь дээрх master-roadmap-ийн Phase 1–4 **биш**; 2026-12-07–08-нд
> хийсэн бүтээгдэхүүний hardening дараалал (Home/SRS, content gate, TTS, mobile)
> юм. Хүний хяналтын тоо, iPhone шалгалтыг **хэтрүүлээгүй**. 

| Шат | Checkpoint | Бодит төлөв |
|---|---|---|
| Phase 1 — Home/SRS truth | `8a496a3` | Нэг өдрийн прогресс (минут), 15/30/60 минутын 3 pace, mission counters нэг эх сурвалжтай. |
| Phase 2 — Golden review gate | `cabe12d` | 200 Golden item; **0 approved / 0 edited / 0 rejected / 200 pending**. `READY_FOR_TTS: NO`. |
| Phase 3 — TTS listening + 1-click SRS | `e0ddf40` | 4 **demo** хичээл (verified 0), native `ja-JP` TTS, Reading/Listening-оос шууд SRS. |
| Phase 4 — Safari/mobile + guest backup | `8d285dc` | `100dvh`/safe-area, ruby wrap, 16px input, guest banner + JSON merge/replace import, `docs/mobile-qa-checklist.md`. |
| Phase 5 — integration sweep | `7fd7ab5` | Listening дуусгахад хичээлийн тооцоолсон минут `activity.min`-д орж Home-ийн цагираг шинэчлэгддэг болсон. |
| Phase 5b — Reading minutes | энэ commit | Мөн адил `markReading(id, minutes)` — Уншлага дуусгахад `passage.minutes` нэгдсэн өдрийн зорилгод орно. |

**Хэмжсэн шалгалт (Phase 4-ийн дараа):** typecheck 0 · vitest **571/571 (40 файл)** ·
`data:lint` 0 error / 21 warning · build 0 (`index` 489.22 kB / gzip 156.74 kB;
`Home` 26.27 kB / gzip 8.11 kB) · Chromium E2E **12/12** (320/390/1280px).

**Хараахан батлагдаагүй:**
- Хүний MN Golden review **0/200** — TTS content gate хаалттай хэвээр.
- Биет iPhone/Safari шалгалт **хийгээгүй**; WebKit Playwright browser суулгагдаагүй.
  Chromium дээрх 320/390/1280 үр дүн нь зөвхөн layout/tap/input-ийг барина.
- 1-click SRS, listening болон reading урокийн Home минутын урсгал Chromium
  E2E-ээр батлагдсан; бодит iOS дээр давтан шалгах шаардлагатай.
