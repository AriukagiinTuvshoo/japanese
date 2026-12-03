# Performance and Mobile Audit

Огноо: 2026-12-03 · Build: `logs/master-audit/build.log` · Mobile хэмжилт: r21 sidebar pass (preview browser, 5174).

---

## 1. Bundle (production build, хэмжсэн)

| Chunk | Size | Gzip |
|---|---:|---:|
| `index` (entry) | **475.93 kB** | **152.44 kB** |
| `MockExam` | 31.09 kB | 10.53 kB |
| `KanjiList` | 20.57 kB | 6.76 kB |
| `Home` | 18.54 kB | 5.89 kB |
| `Book` | 16.74 kB | 4.56 kB |
| `Course` | 16.54 kB | 4.97 kB |
| `Vocabulary` | 16.20 kB | 5.36 kB |
| `react` (vendor) | 11.21 kB | 4.03 kB |
| Бусад 20+ хуудас | 1.8–15.7 kB | < 4.7 kB |

- Route-level split **ажилладаг** — сайн.
- Гэхдээ entry 152 kB gzip нь эхний ачааллын гол хэсэг; `react-dom` 11 kB chunk-д байгаа нь manualChunks-ийн буруу хуваарилалт (react-dom нь entry дотор үлдсэн бололтой).

**P2:** `manualChunks`-ийг `react`, `react-dom` хоёуланг нь vendor chunk болгох; entry 120 kB gzip-ээс доош болгох.

---

## 2. Контентын ачаалал (хамгийн том асуудал)

| Файл | Хэмжээ | Хэзээ татагдана |
|---|---:|---|
| `public/data/index/search.json` | **1.06 MB** | Хайлт нээхэд |
| `public/data/vocab/n1.json` | 2.4 MB | N1 сонгоход |
| `public/data/vocab/n2.json` | 1.5 MB | N2 |
| `public/data/vocab/n3.json` | 1.4 MB | N3 |
| `vocab n5+n4` | 1.16 MB | N5/N4 |
| `public/data` нийт | **13 MB** | Аажмаар |
| `content` нийт | 3.1 MB | Build-д |
| `dist` нийт | 14 MB | Deploy |

- `loadAllVocab()` нь **5 файл (≈6.9 MB)**-ыг зэрэг татна (`src/lib/data.ts:47`). Home/SRS/Plan үүнийг ашигладаг бол ачаалал өндөр.
- `loadSearchIndex()` 1 MB-ыг бүхэлд нь татна.

**P1:** 
1. Эхний дэлгэцэд зөвхөн тухайн түвшин + meta ачаалах (аль хэдийн `loadVocab(level)` бий — `loadAllVocab`-ыг хаана ашиглаж байгааг шалгах).
2. Search индексийг түвшин тус бүрээр хуваах (`search-n5.json` …), эхний 200 үр дүнг л ачаалах.
3. JSON-ыг minify (аль хэдийн) + талбарын нэрийг богиносгох (аль хэдийн `w`, `r`, `mn`) — нэмэлт боломж.

**Acceptance:** Home эхний ачаалал < 1.5 MB; search эхний үр дүн < 2 s (4G); N1 сонгоход л N1 файл татагдана.

---

## 3. PWA / offline

| Зүйл | Төлөв | Тайлбар |
|---|---|---|
| Manifest | ✅ | standalone, icons 192/512/maskable, lang mn |
| Service worker | ✅ production-only | `main.tsx` `import.meta.env.PROD` |
| App shell cache | ✅ | `BASE`, manifest |
| `/data/**` cache-first | ✅ | 13 MB нэг л удаа |
| Navigation fallback | ✅ | `fetch().catch(() => caches.match(BASE))` |
| Google Fonts offline | ❌ | Cross-origin тул SW кэшлэхгүй (`sw.js:24`) |
| Cache versioning | ⚠️ | `VERSION = "v1"` — data шинэчлэгдэхэд хуучин cache үлдэнэ |
| Offline write queue / sync | ❌ | Sync байхгүй |

**P1:** фонтыг `public/fonts/`-д self-host хийх (4 гэр бүл, зөвхөн ашиглаж буй weight-ууд) — офлайн бүрэн болно, мөн FOUT багасна.
**P2:** `sw.js`-ийн VERSION-ыг build-ийн hash-аас inject хийх (эсвэл `data` cache-д stale-while-revalidate ашиглах).

---

## 4. Mobile (r21 хэмжилт)

Ажлын мод дээрх `src/components/Shell.tsx` (commit хийгдээгүй) дараах хэмжилтийг preview browser дээр үзүүлсэн:

| Viewport | Sidebar/drawer | Мөрийн өндөр | Тайрагдсан шошго | Overflow |
|---|---|---:|---:|---|
| 1440×900 | 284 px aside | 48 px | **0** (өмнө 2) | `docOverflowX` false |
| 1024×800 | 284 px | 48 px | 0 | 0 |
| 390×844 | 327 px drawer | 48 px | 0 | 0 |

- Цэс нь бие даан скроллтой (`min-h-0 flex-1 overflow-y-auto`), профайл товч pinned — 22 мөр 1,674 px байсан асуудал зассан.
- `mainPadLeft` = 284 px (lg).
- Console error 0.
- **Энэ хэмжилт commit хийгдээгүй ажлын мод дээрх кодод хамаарна.**

**P2:** 320 px (iPhone SE) ба safe-area (notch) бодит төхөөрөмж дээр шалгаагүй; `env(safe-area-inset-*)` ашиглалтыг шалгах.

---

## 5. Accessibility

| Шалгуур | Төлөв | Нотолгоо |
|---|---|---|
| `lang="mn"` | ✅ | `index.html:2` |
| `viewport-fit=cover` | ✅ | `index.html:5` |
| Гарчиг/шошго | ✅ | PageHeader, `aria-label` nav |
| Товчны tap target | ⚠️ | Гол товч 44px+; зарим icon товч 32–36px (r21-д 48px мөр болгосон) |
| Focus ring | ⚠️ | `outline-none` + ring ихэвчлэн байгаа; бүх интерактив элементэд баталгаажаагүй |
| Контраст | ✅ | r20-д caption 4.82:1 болгосон |
| Screen reader урсгал | ❌ | Шалгагдаагүй |
| Keyboard navigation | ⚠️ | Хэсэгчилсэн; modal focus trap байгаа эсэх шалгаагүй |

**P2:** `axe`/Lighthouse accessibility аудит хийх; focus trap, skip link, `aria-live` (SRS үнэлгээний үр дүн) нэмэх.

---

## 6. Гүйцэтгэлийн эрэмбэ

| # | Ажил | Severity | Хүлээгдэх нөлөө |
|---|---|---|---|
| 1 | `loadAllVocab`-ыг эхний дэлгэцээс салгах | P1 | эхний ачаалал −5 MB |
| 2 | Search индексийг хуваах | P1 | search −800 kB |
| 3 | Фонт self-host | P1 | офлайн + FOUT |
| 4 | `manualChunks` засах | P2 | entry −30 kB gzip |
| 5 | SW versioning | P2 | stale data арилна |
| 6 | Lighthouse/axe | P2 | хэмжигдэх a11y оноо |

**Хэмжлийн тэмдэглэл:** энэ аудитэд Lighthouse, throttled 4G, бодит утасны хэмжилт **хийгээгүй**. Дээрх тоо нь build болон DOM хэмжилт; сүлжээний бодит хугацаа батлагдаагүй.
