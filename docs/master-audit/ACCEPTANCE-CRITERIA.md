# Acceptance Criteria

Огноо: 2026-12-03 · Phase бүрийн «дууссан» гэдгийн хэмжигдэх нөхцөл. Бүгд автомат шалгалт эсвэл тодорхой гараар хийх хэмжилттэй.

**Дүрэм:** «мэдэгдэхүйц сайжирсан» гэсэн шалгуур хориотой — зөвхөн тоо, exit code, эсвэл давтах боломжтой хэмжилт.

---

## 1. Нийтлэг gate (бүх Phase)

| # | Шалгуур | Хэмжих арга | Босго |
|---|---|---|---|
| G-1 | Typecheck | `tsc -b --noEmit` | exit 0 |
| G-2 | Unit тест | `vitest run` | exit 0, 0 fail |
| G-3 | Production build | `vite build` | exit 0 |
| G-4 | Өгөгдлийн schema | `data:validate` | exit 0, 0 error |
| G-5 | Бүтцийн аудит | `data:audit` | radical/ruby/meta алдаа 0 |
| G-6 | Dependency | `npm audit --omit=dev` | 0 high/critical |
| G-7 | Release gate | `data:review:check` | Phase 1-д 1 (зөв), Phase 2-оос 0 эсвэл батлагдсан босго |
| G-8 | Regression | `test:smoke`, `test:routes` | exit 0 |
| G-9 | Git | `git status` | санамсаргүй файл 0; secret 0 |

**G-1…G-9-ийн аль нэг улаан бол Phase дуусаагүй.**

---

## 2. Phase 1 — Release truth & safety

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 1-A | Vite advisory хаагдсан | `npm audit` | `vite` advisory 0 |
| 1-B | `ws` advisory хаагдсан | `npm audit` | `ws` advisory 0 |
| 1-C | CI release gate | PR нээх | `data:review:check` ажиллана (улаан бол блок) |
| 1-D | CI dependency gate | PR нээх | high/critical үед блок |
| 1-E | Production AI | deploy URL `/api/health`, `/api/exam/generate` | 200 + question, эсвэл AI UI бүрэн байхгүй |
| 1-F | Admin UX | `#/admin` нээх | ErrorBox биш тодорхой мессеж |
| 1-G | Тоо нийцэл | UI vs `meta.json` | 2,794 ханз, 20 уншлага (эсвэл динамик) |
| 1-H | README drift | `grep` sync/sync endpoint | «синк хийнэ» гэсэн хуурамч мэдэгдэл 0 |
| 1-I | Deploy шинэчлэл | deploy сайт | 20 уншлага, 2,794 ханз |
| 1-J | Нөөцлөлт | localStorage устгах тест | snapshot-оос сэргээнэ |
| 1-K | Branch protection | GitHub UI | required check + review |

**Phase 1 дуусах нөхцөл:** G-1…G-9 + 1-A…1-K бүгд хангагдсан; **контентын хяналт хараахан 0 хэвээр байж болно** (энэ нь Phase 2).

---

## 3. Phase 2 — Content truth

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 2-A | P0 8 утга | `review-mn show <id>` | 8/8 `reviewed`, `curated`, hash-bound |
| 2-B | N5–N3 үг | review store | `reviewed` ≥ 60% (N5 100%, N4 80%, N3 60%) |
| 2-C | Ханзны холбоос үг | `review-mn check` | эхний 2,000 `reviewed`; P0 0 |
| 2-D | Давхардсан бүлэг | audit | 1,060 бүлэг шийдвэрлэгдсэн (утга эсвэл «синоним» тэмдэглэл) |
| 2-E | Фуригана | `data:audit` | `furiganaMissing` = 0 |
| 2-F | Дүрмийн холбоос | `data:audit` | `withoutRelations` = 0 |
| 2-G | Жишээгүй үг | `data:audit` | < 1,000 (< 10%) |
| 2-H | Жишээ түвшин | шинэ талбар + шалгалт | N5 жишээ 95%+ N5 хүрээнд |
| 2-I | Meta freshness | `data:audit` | `staleBuiltAt` false |
| 2-J | Release gate | `data:review:check` | 0 **эсвэл** бичгээр батлагдсан хэсэгчилсэн босго |

**Phase 2 дуусах нөхцөл:** 2-A…2-J; `data:review:check`-ийн шийдвэр бичигдсэн (чимээгүй буулгалт хориотой).

---

## 4. Phase 3 — Reading & Listening

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 3-A | Уншлагын тоо | `content/reading.json` | ≥ 50, түвшин бүрт ≥ 10 |
| 3-B | Асуултын тоо | мөн | ≥ 4/эх, 100% |
| 3-C | Асуултын төрөл | шошго | 4 төрөл тус бүр ≥ 20% |
| 3-D | Сонсголын тоо | `content/listening.json` | ≥ 20, 5 түвшин |
| 3-E | Транскрипт | мөн | 100% |
| 3-F | Лиценз | мөн | `license` талбар 100%, зөвшөөрөгдсөн жагсаалт |
| 3-G | Диктант | UI + тест | SRS-д бүртгэгдэнэ |
| 3-H | Shadowing | UI + activity | `activity.min` нэмэгдэнэ |
| 3-I | Mock exam сонсгол | blueprint тест | 聴解 асуулт 0 биш, бүх түвшинд |
| 3-J | Лиценз бус аудио | audit | 0 |

---

## 5. Phase 4 — AI

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 4-A | Хүний үнэлгээ | 100 дээж, 2 үнэлэгч | ≥95% «тохирсон» |
| 4-B | Хоёр зөв хариулт | үнэлгээ | 0 |
| 4-C | Түвшний тохирол | автомат үгийн шалгалт | ≥90% зорилтот түвшин |
| 4-D | MN тайлбар | үнэлгээ | 100% монгол, зөв хариултыг дурдсан |
| 4-E | Өдрийн хязгаар | туршилт | хэтрэхэд 429, тоо хэмжигдэнэ |
| 4-F | Backoff | 503 симуляц | 3 оролдлого, дараа тодорхой мессеж |
| 4-G | Observability | лог | 7 хоногийн тайлан гаргана |
| 4-H | «Албан ёсны» мэдэгдэл | grep UI + prompt | 0 |

---

## 6. Phase 5 — Accounts & Cloud

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 5-A | Signup/login | E2E | 200 + session |
| 5-B | Auth guard | токенгүй | 401 |
| 5-C | Admin role | энгийн хэрэглэгч | 403 |
| 5-D | Sync | 2 төхөөрөмж | 30 с дотор ижил `rev` |
| 5-E | Conflict | зэрэгцээ бичилт | өгөгдөл 0 алдагдал, `mergeDocs` |
| 5-F | Offline→online | сүлжээ таслах | дараалал илгээгдэнэ |
| 5-G | Export | хэрэглэгч | бүх өгөгдөл JSON |
| 5-H | Delete | хэрэглэгч | бүрэн устгана, 30 хоногт |
| 5-I | Privacy | AI prompt | илгээгдэх өгөгдөл бодлогод бичигдсэн |

---

## 7. Phase 6 — FSRS / Adaptive

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 6-A | Review log | storage | карт бүрийн бүрэн түүх |
| 6-B | FSRS fit | 4 долоо хоногийн A/B | 90% retention-д review −15% |
| 6-C | Migration | хуучин карт | хуваарь эвдрэхгүй, тест |
| 6-D | Retention тохиргоо | UI | 70–97%, нөлөө тайлбарласан |
| 6-E | Adaptive | accuracy <60% | хүндрэл буурна, тест |

---

## 8. Phase 7 — Speaking

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 7-A | Дэмжлэг шалгалт | browser matrix | дэмжигдэхгүй үед тодорхой мессеж |
| 7-B | «Албан ёсны оноо» | UI | 0 мэдэгдэл |
| 7-C | AI яриа | E2E | хариулт + feedback |

---

## 9. Phase 8 — Perf / A11y / Mobile

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 8-A | Эхний ачаалал | Lighthouse/network | < 1.5 MB, LCP < 2.5 s (4G) |
| 8-B | Search | хэмжилт | < 2 s (4G) |
| 8-C | Bundle entry | build | < 120 kB gzip |
| 8-D | Accessibility | axe/Lighthouse | ≥ 90, critical 0 |
| 8-E | 320 px | browser | тайралт 0, overflow 0 |
| 8-F | Safe-area | бодит iOS | notch-той зөв |
| 8-G | Офлайн фонт | SW | фонт зөв |

---

## 10. Phase 9 — Release readiness

| # | Шалгуур | Хэмжих | Босго |
|---|---|---|---|
| 9-A | Branch protection | GitHub | required check + review |
| 9-B | Secret rotation | процесс | 90 хоног, туршигдсан |
| 9-C | Зардлын alert | Google Cloud | тохируулсан, туршигдсан |
| 9-D | Backup/restore | туршилт | 100% сэргээлт |
| 9-E | Rollback | туршилт | 10 мин дотор |
| 9-F | Privacy policy | баримт | нийтлэгдсэн, AI хэсэг тодорхой |

---

## 11. «Production ready» гэж нэрлэх нөхцөл

Дараах бүгд биелсэн үед л:

1. G-1…G-9 бүгд ногоон.
2. Phase 2-ийн контентын босго бичгээр батлагдсан (P0 0, N5–N3 хянагдсан).
3. Phase 3-ийн сонсгол ≥ 20, уншлага ≥ 50.
4. Auth/sync production-д (Phase 5) **эсвэл** бүтээгдэхүүн «локал-only» гэж албан ёсоор байрласан.
5. `npm audit --omit=dev` 0 high/critical.
6. Нөөцлөлт/сэргээлт туршигдсан.
7. Branch protection + CI gate идэвхтэй.
8. AI чанар 100 дээжээр батлагдсан (хэрэв AI production-д байгаа бол).

Аль нэг нь дутуу бол «production ready» гэж **хэлэхгүй**.

---

## 12. Хэмжилтийн бүртгэл (Phase бүрд)

Phase дуусахад дараах хүснэгтийг бөглөж, `docs/master-audit/` дотор хадгална:

| Phase | Огноо | G-1…G-9 | Phase gate | Гараар хийсэн | Хийгээгүй |
|---|---|---|---|---|---|
| 0 | 2026-12-03 | 1,2,3,4,5 OK; 6 **FAIL** (6 advisory); 7 = 1 (зөв); 8 OK | — | git, curl, audit | Lighthouse, browser E2E, 2 үнэлэгч |
| 1 | | | | | |
| 2 | | | | | |

**G-6 одоо улаан** (`npm audit --omit=dev` → `ws` high) — Phase 1-ийн эхний ажил.
