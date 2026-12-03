# AI and Backend Audit

Огноо: 2026-12-03 · Бүх endpoint бодитоор curl-ээр дуудаж шалгасан.

---

## 1. Бодит endpoint тооллого

`server/index.mjs` бүх route:

| Method | Path | Төлөв | Хэмжилт |
|---|---|---|---|
| GET | `/api/health` | ✅ | `200 {"ok":true,"version":"3.0.0","ai":"configured"}` |
| POST | `/api/exam/generate` | ⚠️ | handler байгаа; өнөөдөр `503 unavailable` |
| — | `/api/auth/register`, `/login`, `/me`, `/logout`, `/profile` | ❌ | **404** |
| — | `/api/sync`, `/api/sync/pair`, `/api/sync/pair/redeem` | ❌ | **404** |
| — | `/api/admin/overview`, `/queue`, `/queue/:id`, `/import` | ❌ | **404** |

`src/lib/api.ts` нь дээрх бүх зам руу дууддаг тул клиентэд:
- `Admin` хуудас → ErrorBox,
- `AccountModal` → «Локал-only» (шударга),
- `store.tsx` → `ACCOUNT_BACKEND_AVAILABLE=false` тул auth/sync-ийг огт дуудахгүй.

---

## 2. AI архитектур

```
AiExamPanel (browser)
  POST /api/exam/generate { level, section, count, avoid[], focus[] }
    ├─ sameOrigin()  → 403 өөр эх сурвалж
    ├─ rate limit 8 / 10 мин / IP (MemoryRateStore эсвэл Redis REST)
    ├─ body ≤ AI_LIMITS.maxBodyBytes
    ├─ normalizeAiRequest() — level/section whitelist, count ≤ 20
    └─ generateAiExam()
         ├─ GEMINI_API_KEY (server only)
         ├─ gemini-3.8-flash, responseSchema JSON, maxOutput 32,768
         ├─ timeout 60 s, дээд 2 оролдлого
         ├─ extractJson → validateAiBatch (client-тэй ижил дүрэм)
         └─ sourceType = "ai_generated" (албан ёсны гэж шошголох хориотой)
```

---

## 3. AI-ийн хүчтэй тал (хадгалах)

| # | Зүйл | Нотолгоо |
|---|---|---|
| 1 | Түлхүүр зөвхөн серверт, `.env` gitignore-той | `.gitignore:11`, `server/index.mjs` |
| 2 | Same-origin шалгалт (CSRF) | `api/exam/generate.ts:55-58`, 4 тест |
| 3 | IP rate limit + spoofed XFF хамгаалалт | `server/clientIp.ts`, 12 тест; тест «spoofed XFF cannot reset quota» |
| 4 | Body cap, level/section whitelist, count cap | `src/lib/aiExam.ts` `AI_LIMITS` |
| 5 | Бүтцийн валидаци: 4 сонголт, давхардал, placeholder, тайлбар ≥15 тэмдэгт | `aiExam.test.ts`, `aiExamNeedsReview.test.ts` |
| 6 | Upstream алдааг ангилж, key/стек задруулахгүй | `classifyUpstream()` 6 төрөл |
| 7 | «AI үүсгэсэн — албан ёсны JLPT биш» гэж тогтмол харуулна | `api/exam/generate.ts:100`, `note` |
| 8 | Shared rate store (Upstash-compatible, atomic MULTI/EXEC) бэлэн | `RateStoreError`, `HttpRateStore` |
| 9 | Stub генератороор 34 тест — сүлжээгүйгээр логик батлагдана | `server/generate.test.ts` |

Энэ нь олон төслийн AI интеграцаас **илүү болгоомжтой** хийгдсэн.

---

## 4. Гол дутагдал

### AI-01 · Production-д AI байхгүй — **P0**

- Deploy нь GitHub Pages static (`deploy.yml`).
- `api/exam/generate.ts` нь Node function; `vercel.json`/`netlify.toml` **байхгүй**.
- Локал сервер дээр health 200, гэхдээ production дээр `/api/*` = 404.

**Нөлөө:** «AI дасгал» товч deploy дээр ажиллахгүй; хэрэглэгч сүлжээний алдаа харна. AI боломж 100% зарлагдсан ч 0% хүрнэ.
**Шийдэл:** host шийдвэр (Vercel/Cloudflare Function) эсвэл AI-г production-оос нуух.
**Acceptance:** production URL дээр health 200 + бодит асуулт; эсвэл UI-д AI огт харагдахгүй.

### AI-02 · Бодит чанар батлагдаагүй — **P1**

Өнөөдрийн хэмжилт: N5, vocabulary, 2 асуулт → `503 {"code":"unavailable"}` (`logs/master-audit/ai-live.json`). Өмнөх аудит (2026-11-05) ч бодит дээж авч чадаагүй.

Тиймээс дараах асуултад **хариу байхгүй**:
- Япон хэл байгалийн уу?
- Дистракторууд N5-д тохирсон уу, эсвэл N2-ийн үг орсон уу?
- MN тайлбар зөв, бүрэн үү?
- Нэг асуултад хоёр зөв хариулт байх тохиолдол хэд вэ?

**Шийдэл:** `npm run verify:ai` (байгаа) ажиллуулж, 5 түвшин × 4 хэсэг × 5 асуулт = 100 дээж авч, **хоёр хүн** бие даан үнэлэх; үр дүнг `artifacts/`-д хадгалах.
**Acceptance:** ≥95% асуулт «зөв/тохирсон», 0 «хоёр зөв хариулт», 0 «албан ёсны» гэсэн мэдэгдэл.

### AI-03 · Зардлын өдрийн хязгаар байхгүй — **P1**

- Одоо: 8 хүсэлт / 10 мин / IP, нэг хүсэлт ≤ 20 асуулт.
- Теоретик дээд: 8 × 6 × 24 = 1,152 хүсэлт/өдөр/IP × 20 = 23,040 асуулт/өдөр/IP.
- Auth байхгүй тул хэн ч (IP олон байвал) төлбөртэй түлхүүрийг ашиглаж болно.
- `MemoryRateStore` нь instance-local — олон instance үед квот үржинэ (Redis тохируулаагүй бол).

**Шийдэл:** (a) өдрийн глобал хязгаар (жишээ нь 500 хүсэлт/өдөр) DB/Redis-д; (b) auth ирсний дараа per-user quota; (c) `RATE_LIMIT_REDIS_URL`-ийг production-д заавал тохируулах.
**Acceptance:** өдрийн дээд хязгаар хэтэрвэл 429; зарцуулалт хэмжигдэнэ.

### AI-04 · AI асуултын түвшний калибраци байхгүй — **P1**

- Prompt нь «level-appropriate» гэж хэлдэг ч хэрэгжүүлэх шалгалт нь зөвхөн `level` талбар таарсан эсэх (`validateAiBatch`).
- N5 асуултад N2-ийн үг орсон ч валидатор барихгүй.
- **Шийдэл:** асуултын текст дэх үгсийг тухайн түвшний сангаас шалгах (жишээ нь N5 асуултад N3+ үг 10%-иас хэтрэхгүй); эсвэл хүний үнэлгээгээр калибраци.
**Acceptance:** 100 дээжийн 90%+ нь зорилтот түвшний үгсийн санд багтана.

### AI-05 · Observability байхгүй — **P1**

- AI алдааны төрөл (`code`) логлогдохгүй; зөвхөн клиент рүү буцаана.
- Хэдэн хүсэлт, хэдэн асуулт, хэдэн татгалзсан (`rejected`) — хэмжих газар байхгүй.
- **Шийдэл:** серверт JSON log (model, level, section, count, rejected, attempts, latency, code) — key биш.
**Acceptance:** 7 хоногийн AI тайланг лог-оос гаргаж чадна.

---

## 5. Backend-ийн ерөнхий үнэлгээ

| Давхарга | Төлөв | Тайлбар |
|---|---|---|
| Static контент | ✅ | 13 MB JSON, pipeline-аар үүсдэг |
| AI function | ⚠️ | Код сайн, deploy байхгүй |
| Auth | ❌ | 0 endpoint, 0 DB |
| Sync | ❌ | 0 endpoint; merge логик бэлэн |
| Admin | ❌ | UI бэлэн, API 0 |
| DB | ❌ | Ямар ч DB schema/connection байхгүй |
| Backup | ⚠️ | Зөвхөн гараар JSON export |
| Observability | ❌ | Лог, metric, error tracking 0 |
| Rate limit | ⚠️ | AI-д л; auth/sync-д байхгүй |

**Дүгнэлт:** Backend нь «AI нэг endpoint»-ийн хэмжээнд л байна. Auth/sync/DB-г Phase 5-д тусдаа шийдвэрээр хийх ёстой; одоогийн `api.ts` интерфейс нь ирээдүйн серверийн гэрээг аль хэдийн тодорхойлсон (rev-based sync) — үүнийг ашиглах нь зөв.

---

## 6. AI-г «багш» болгох боломж (Phase 4)

Одоогийн AI нь зөвхөн асуулт үүсгэгч. Хэрэглэгчийн түвшин, алдаа, сул талыг мэддэг «хувийн багш» болгохын тулд:

1. `doc.mistakes` + `weakestAreas()`-ийг prompt-ийн `focus` болгон аль хэдийн дамжуулж байна — суурь бэлэн.
2. Харилцан яриа (multi-turn) интерфейс, SRS-тэй холбосон тайлбар, монгол хэлээр заавар — шинэ ажил.
3. **Зардал ба хяналт:** per-user quota, кэш (ижил асуултыг дахин үүсгэхгүй), модель сонголт.
4. **Хязгаар:** AI нь алдааг «заавал» зөв засахгүй; хүний review-тэй контентыг орлохгүй.

Эрэмбэ: AI багш нь Phase 2 (контент) ба Phase 3 (шалгалт) дууссаны дараа л утга учиртай.
