# Ханзны хэсгийг сайжруулах судалгаа ба төлөвлөгөө

Огноо: 2026-11-12  
Хүрээ: `src/pages/KanjiList.tsx`, `src/pages/KanjiDetail.tsx`, `src/components/KanjiStudy.tsx`, `src/lib/*`  
Төлөв: **K1–K3 хэрэгжсэн** — `KanjiDenseGrid`, `KanjiQuickPanel`, URL state/keyboard, `mq`/`MN`/`EN` шошго; K4 (хэмжилт, screen-reader шалгалт) үлдсэн.


## 1. Товч дүгнэлт

Одоогийн ханзны хэсэг нь жишиг `jlptstudy.net`-ийн N2 kanji list-ээс **илүү гүнзгий**:

- SRS төлөв, due cards
- бичих дасгал, stroke order
- radical/state/search/sort
- мnemonic, words, source, TTS

Гэхдээ жишиг хуудасны давуу тал нь **400 ханзыг нягт нэг дэлгэцээр скан хийж, нэг ханз дээр дармагц уншилт + compound-уудыг шууд харах** урсгал юм. Манайд энэ нь 84 карт/хуудас, 6 багана, тусдаа detail route болж хуваагдсан.

Санал болгож буй чиглэл:

> **Нэг “explorer” дотор нягт ханзны grid + сонгосон ханзны sticky quick panel; бүрэн detail хуудсыг гүнзгий суралцахад хэвээр үлдээнэ.**

Энэ нь жишигийг хуулах биш, манай SRS/бичих/чанарын давуу талыг хадгалсан **scan → inspect → act** урсгал болно.

## 2. Одоогийн байдлын аудит

### 2.1 Боломжууд

`src/pages/KanjiList.tsx`:

- `level`, `browse/study/write` tab
- хайлт: ханз, on/kun, EN, MN
- radical шүүлт
- SRS state/favorite шүүлт
- `freq/stroke/grade/level` sort
- 84/хуудас pager
- `KanjiStudy` SRS session
- `KanjiDetail`: overview, stroke order, SRS, mnemonic, words, source

`src/pages/KanjiDetail.tsx`:

- том ханз, on/kun, radical, grade, frequency, stroke count
- TTS, favorite, SRS grading
- stroke order, writing pad
- words tab, word links
- source/license

Энэ нь өрсөлдөгч хуудсанд байхгүй зүйлс тул **устгахгүй, дахин ашиглана**.

### 2.2 Гол дутагдал

| # | Асуудал | Бодит нотолгоо | Үр нөлөө |
|---|---|---|---|
| 1 | Ханз хэт том картад, цөөн харагдана | `PER_PAGE=84`, `xl:grid-cols-6` | N2-ын 400 ханзыг 5 хуудас, 6 баганаар үзнэ; хурдан скан хийхэд удаан |
| 2 | Сонгосон ханзны detail руу шилжихэд context алдагдана | `KanjiList` → `KanjiDetail` route | Буцах үед q/rad/state/sort/page локал state тул хадгалагдахгүй |
| 3 | Шүүлтүүр URL-д хадгалагдахгүй | `q`, `rad`, `state`, `sort`, `page` нь `useState` | Линк хуваалцах, refresh, back/forward хийхэд тохиргоо алдагдана |
| 4 | Browse үед stroke бүхэлдээ ачаална | `loadStrokes(level)` useEffect дотор шууд | 400 ханзны grid-д шаардлагагүй payload; N1 дээр илүү мэдрэгдэнэ |
| 5 | Grid tile-ийн accessibility сул | `<a>` дотор зөвхөн ханз/уншилт; status нь өнгөт цэг | Screen reader, keyboard, өнгө ялгах чадвар муу |
| 6 | Compound-ийн хэл/чанар буруу тайлбарлагдана | `w[].mn`-д англи утга; UI зарим газар MN гэж харуулна | Хэрэглэгч англи утгыг монгол гэж ойлгоно; Phase 38-ын 0 reviewed-той зөрчилдөнө |
| 7 | `level` sort нь level дотор утгагүй | нэг level дотор `b.f`-ээр эрэмбэлнэ | Сонголтын нэр ба зан төлөв тохирохгүй |
| 8 | Гүйцэтгэлийн хязгаар тодорхойгүй | N1 1,754 ханз | Бүх ханзыг нэг дор render хийх эсэхийг measure хийх шаардлагатай |

### 2.3 Өгөгдлийн бодит байдал

`public/data/kanji/*.json`:

| Түвшин | Ханз | `mq` | Дундаж compound | Compound нийт |
|---|---:|---|---:|---:|
| N5 | 84 | draft 84 | 10.9 | 912 |
| N4 | 169 | draft 169 | 10.4 | 1,754 |
| N3 | 387 | draft 387 | 9.5 | 3,671 |
| N2 | 400 | draft 400 | 5.5 | 2,204 |
| N1 | 1,754 | auto 1,754 | 1.8 | 3,179 |

- Бүх ханзны `mq` нь **curated биш**: N2 бүхэлдээ `draft`, N1 бүхэлдээ `auto`.
- N2-ын 2,204 compound-оос **2,193 (99.5%)** нь Latin/English төрхтэй утгатай. Нийт 11,720-оос 11,545 нь ижил байдалтай.
- N2: 2 ханз compoundгүй, 1 ханз radicalгүй.
- N1: 389 ханз radicalгүй, 2 ханз English утгагүй, 1 ханз on/kunгүй.
- `meta.content.kanjiMnemonics = 0`.
- Phase 38-ын review store: **0 reviewed**, 11,720 `w` row unreviewed.

Тиймээс UI нь `mn` гэсэн талбарыг шууд “монгол” гэж харуулахгүй; **эх хэл, чанарын шошгыг** харуулах ёстой.

## 3. Жишиг хуудасны судалгаа

`https://www.jlptstudy.net/N2/?kanji-list`:

- N5–N2 level selection
- маш нягт, бараг 18 баганат ханзны grid
- ханз дээр дарахад доор нь:
  - том ханз
  - English meaning
  - JIS code
  - on/kun reading
  - dictionary link
  - compounds: word, reading, English meaning, POS
- зар, гадаад дэлгүүрийн холбоос байна
- SRS, MN quality, stroke order, writing, quiz байхгүй

**Авах:**

- нягт скан
- нэг товшилтоор шууд detail
- reading + compound-ийг нэг дор
- dictionary/source холбоос

**Авахгүй:**

- зар, affiliate
- зөвхөн англи утга
- detail-ийг урт хуудасны доор байрлуулж, сонгосон ханзаа алдах
- SRS/бичих боломжийг орхих

## 4. Санал болгож буй UX

### 4.1 Үндсэн урсгал

1. Хэрэглэгч N2-ыг сонгоно.
2. Нягт grid-ээс ханз сонгоно.
3. Баруун талын sticky quick panel тухайн ханзыг шууд харуулна.
4. “Бүрэн мэдээлэл” → одоогийн `KanjiDetail`
5. “Бичих” → `write/<char>`
6. “SRS-д нэмэх/Суралцах” → одоогийн `grade`

### 4.2 Desktop wireframe

```text
┌──────────────────────────────────────────────────────────────┐
│ 漢字帳  Ханз                         [Бичих] [Суралцах]       │
│ N2 · 400 ханз · 12 суралцсан                                  │
├──────────────────────────────────────────────────────────────┤
│ [Хайлт........] [Бүх төлөв ▾] [Эрэмбэ ▾] [Нягт|Карт]          │
│ [Бүх radical] [口 24] [日 18] [木 16] ...                     │
├───────────────────────────────────┬──────────────────────────┤
│  腕 湾 和 論 録 老 労 路 連 練 恋  │  ┌────────────────────┐  │
│  列 歴 齢 零 礼 冷 例 令 類 涙 輪  │  │       党           │  │
│  緑 領 量 良 療 涼 両 了 粒 留 流  │  │  намын, нам        │  │
│  略 率 律 陸 裏 利 卵 乱 落 絡 頼  │  │  とう / なかま     │  │
│  翌 浴 欲 陽 踊 要 葉 溶 様 容 幼  │  │  10 зурлага · 儿   │  │
│  ...                              │  │  [★] [🔊] [SRS]    │  │
│                                   │  ├────────────────────┤  │
│  18 багана × олон мөр             │  │ Compound           │  │
│  Сонгосон: shu ring               │  │ 党員 とういん ...  │  │
│                                   │  │ 政党 せいとう ...  │  │
│                                   │  │ [Бүх үг →]         │  │
│                                   │  └────────────────────┘  │
└───────────────────────────────────┴──────────────────────────┘
```

Гол ялгаа: жишиг шиг **grid + detail**, гэхдээ detail нь баруун талд sticky. Урт grid-ийн доор detail тавьбал 400 ханзны дунд сонгосон ханзны context алдагдана.

### 4.3 Mobile wireframe

```text
[Хайлт..............]
[Бүх төлөв ▾] [Эрэмбэ ▾]
[口] [日] [木] [人] ...
┌──────────────────────────┐
│ 腕 湾 和 論 録 老 労 路  │  8 багана
│ 連 練 恋 列 歴 齢 零 礼  │
│ ...                      │
└──────────────────────────┘
┌─ Сонгосон: 党 ──────────┐
│ 党  намын, нам          │
│ とう / なかま           │
│ [Бүрэн мэдээлэл] [Бичих]│
└──────────────────────────┘
```

- Grid-ийн дараа inline quick panel (эсвэл bottom sheet).
- Detail рүү шилжихгүй тул буцах үед grid байрлал хадгалагдана.

## 5. Дэлгэрэнгүй шаардлага

### 5.1 Dense grid

- `aspect-square`, min 44×44 px touch target.
- Desktop: 16–18 багана; tablet: 12; mobile: 8.
- `font-mincho`, 24–28 px; hover/focus/selected төлөв.
- Сонгосон tile: `ring-2 ring-shu-500`, `aria-selected`.
- Status:
  - new: хоосон/саарал
  - learning: kin
  - review: ai
  - mastered: matcha
  - favorite: жижиг ★
- Зөвхөн өнгө биш: `aria-label` болон quick panel дээр текст.
- Мөр бүрт 18 tile; эхний viewport-д ~90 ханз харагдана.

### 5.2 Quick panel

Дараах мэдээллийг харуулна:

- том ханз, MN/EN утга, `mq` chip
- on/kun, radical, stroke, grade, frequency
- TTS, favorite
- SRS state + “SRS-д нэмэх”/“Суралцах”
- 5–8 compound:
  - word
  - reading
  - утга + хэл/чанарын шошго (`MN`, `EN`, `draft`, `auto`)
  - `Vocab` detail линк
- “Бүрэн мэдээлэл”, “Бичих дасгал”
- dictionary холбоос (жишээ нь Jisho) — шинэ API биш, зөвхөн гадаад линк

### 5.3 View modes

- **Нягт** — шинэ default, desktop.
- **Карт** — одоогийн `KanjiTile`, mobile/default alternative.
- Сонголт URL-д `view=grid|cards`; хэрэглэгчийн сүүлийн сонголтыг хадгалах бол `profile` schema биш, эхлээд URL/local state.
- Pager:
  - Нягт: бүх шүүгдсэн ханз (N2 400), эсвэл эхний 240 + “бүгдийг харах”.
  - Карт: одоогийн 84/хуудас.
  - N1 1,754 дээр render хэмжиж, шаардлагатай бол 240-аар chunk.

### 5.4 Filters

- Хайлт: ханз, on/kun, EN, MN; kana normalize; romaji дэмжлэг нэмэх боломжтой.
- State chips: Бүгд / Шинэ / Суралцаж / Давталт / Эзэмшсэн / ★.
- Radical chips: тоотой, эхний 24.
- Sort:
  - `freq` — давтамж
  - `stroke` — зурлага
  - `grade` — анги
  - `level`-ийг level-scoped view-д хасах эсвэл “Эх дараалал” болгох
- “Шүүлт цэвэрлэх” товч.
- Идэвхтэй шүүлтийн тоо, нийт илэрцийг тодорхой харуулна.

### 5.5 URL state

Жишээ:

```text
#/kanji?level=N2&view=grid&sel=党&state=learning&rad=儿&sort=freq&q=な
```

- `sel` нь 1 ханз; level-д байхгүй бол үл тоомсорлоно.
- `q` бичих үед history spam хийхгүй: 250 ms debounce + `replace`.
- Сонголт солих үед `replace`; “Бүрэн мэдээлэл” рүү явах үед `navigate`.
- Back/forward: grid, filter, selected хадгалагдана.

### 5.6 Keyboard ба accessibility

- Grid дотор ↑↓←→, Home/End.
- Enter → quick panel-ийн “Бүрэн мэдээлэл”; Space → select.
- `/` → search focus; Esc → selection clear.
- Roving tabindex; focus ring тод.
- `aria-label`: `"党, N2, намын нам, 10 зурлага, draft"`.
- `aria-live="polite"` — “400-аас 23 илэрц”, “党 сонгогдлоо”.
- `prefers-reduced-motion` үед hover lift/transition хязгаарлана.
- 44×44 px target, 4.5:1 contrast.

## 6. Архитектур

### 6.1 Component санал

```text
KanjiList
├── KanjiExplorerToolbar      search, state, radical, sort, view toggle
├── KanjiDenseGrid            compact grid, keyboard navigation
│   └── KanjiDenseTile        char + status + favorite + aria
├── KanjiCardGrid             одоогийн KanjiTile (хадгална)
└── KanjiQuickPanel           selected summary + compounds + CTA
    ├── KanjiReadings
    ├── KanjiMetaChips
    └── KanjiCompoundList
```

- `KanjiDetail`-ийг бүү устга; quick panel нь түүний бүрэн хувилбар биш.
- `KanjiReadings`, `KanjiMetaChips` зэрэг жижиг хэсгийг detail болон quick panel хоёулаа ашиглана.
- `KanjiStudy`, `StrokePad`, `Session`-д өөрчлөлт оруулахгүй.
- Шинэ API, шинэ сан, шинэ schema шаардлагагүй.

### 6.2 Pure helper

`src/lib/kanjiExplorer.ts` (шинэ, тесттэй):

- `parseKanjiExplorerQuery(query)`
- `filterKanji(items, { q, rad, state }, srs, favorites)`
- `sortKanji(items, sort)`
- `selectKanji(items, selectedChar)`
- `compoundMeaning(k, vocab?)` — MN/EN ялгах

Ингэснээр UI-аас гадна logic-ыг Vitest-ээр шалгана.

### 6.3 Performance

- `loadKanji(level)` — үргэлж.
- `loadStrokes(level)` — зөвхөн `study`/`write` tab эсвэл quick panel-д stroke order харах үед.
- Quick panel нь `loadFullData()` дуудахгүй; `Kanji.w` болон тухайн level-ийн `vocab`-оос compound мэдээлэл авна.
- Grid-д `useMemo`; render 400 tile.
- N1 1,754 дээр:
  - эхлээд бүх render хэмжих;
  - 200 ms+ бол 240-аар chunk эсвэл `content-visibility: auto`.
- Зургийн asset нэмэхгүй; зөвхөн текст/SVG.

## 7. Агуулгын найдвартай байдал

Энэ нь UI-ийн гол засвар:

- `mq` chip-ийг quick panel болон full detail дээр үргэлж харуулна.
- `mq !== "curated"` бол “Англи эх сурвалж” / “Хянагдаагүй монгол” гэж тодорхойлно.
- Compound-ийн утгыг `w.mn` гэж шууд “MN” болгож болохгүй:
  - эхлээд `Vocab`-оос тухайн `w`/`r`-ийг хайж, `v.mn`, `v.mq` авна;
  - байхгүй бол `w.mn`-ийг `EN` гэж харуулна;
  - хоосон бол “—”.
- Phase 38-ын `reviewed` workflow-той холбоотой тул **compound-ийг бөөнөөр орчуулахгүй**; зөвхөн одоо байгаа утгыг зөв шошголоно.
- N2-ын 400 ханз бүгд draft гэдгийг release/quality тайланд тусгана.

## 8. Хэрэгжүүлэх дараалал

### K1 — Quick explorer (хамгийн өндөр үр нөлөө)

- `KanjiDenseGrid` + tile status/favorite/aria
- `KanjiQuickPanel`
- Desktop sticky layout, mobile inline panel
- `view=grid|cards` toggle
- `loadStrokes` lazy болгох

**Хүлээн авах:** N2 400 ханз нэг grid-д; сонгоход detail шууд; full detail руу шилжих боломжтой; mobile overflow байхгүй.

### K2 — Filters, URL, keyboard

- URL state (`sel`, `view`, `state`, `rad`, `sort`, `q`)
- debounce + replace
- keyboard navigation
- filter chips/counts, clear

**Хүлээн авах:** refresh/back/forward дараа ижил grid; линк хуваалцахад ижил selected/filter; бүх үйлдлийг keyboard-аар хийх боломжтой.

### K3 — Content-aware compounds

- `compoundMeaning` + `Vocab` lookup
- `mq`/`MN`/`EN` шошго
- quick panel-ийн compound линк
- dictionary гадаад холбоос
- `level` sort-ийг засах

**Хүлээн авах:** англи утга `MN` гэж харагдахгүй; `curated/draft/auto` ялгагдана; compound-оос `Vocab` detail руу шилжинэ.

### K4 — Verification

- Pure helper unit tests
- `typecheck`, `build`, `smoke`, `routes`
- N2 400, N1 1,754 render check
- mobile/desktop visual check
- keyboard/screen-reader labels
- no `public/data` changes

## 9. Тестийн төлөвлөгөө

### Unit

- `parseKanjiExplorerQuery`: default, valid, invalid level/char.
- `filterKanji`: ханз/on/kun/EN/MN, radical, state/favorite.
- `sortKanji`: freq/stroke/grade; level sort behavior.
- `selectKanji`: selected char байхгүй бол fallback.
- `compoundMeaning`: MN, EN, empty, Latin-only.
- `href`/URL round-trip.

### Integration / manual

- `npm run typecheck`
- `npm run build`
- `npm run test:smoke`
- `npm run test:routes` (шинэ route query-тэй)
- browser: N2 grid, select, favorite, SRS add, full detail, back
- mobile width 360–430 px, no horizontal scroll
- keyboard: arrows, Enter, `/`, Esc
- N1 1,754 grid: render/scroll хэмжих
- `git diff --check`; `public/data` hash өөрчлөгдөхгүй

## 10. Эрсдэл ба бууруулалт

| Эрсдэл | Нөлөө | Бууруулах |
|---|---|---|
| Dense grid хэт жижиг, touch хэцүү | Mobile UX муу | 44 px min, 8 багана, quick panel том |
| 1,754 N1 tile удаан | Scroll/first paint | measure; chunk/`content-visibility` |
| Detail logic давхардана | Засвар хийхэд зөрүү | `KanjiReadings`/`KanjiMetaChips` хуваалцах; full detail хэвээр |
| URL sync history spam | Back товч эвдэрнэ | debounce + replace; зөвхөн selection/filter бүрэн өөрчлөгдөхөд push |
| Compound англи утгыг MN гэж харуулах | Буруу мэдлэг | хэл/чанарын шошго, `Vocab.mq` ашиглах |
| Шинэ dependency | Bundle өснө | нэмэхгүй; одоогийн React/Tailwind |
| Content-ийг бөөнөөр засах | Phase 38 workflow эвдэнэ | UI-д л шошго; review-оор л утга солино |

## 11. Хэмжих үзүүлэлт

- N2 дээр нэг дэлгэцэд харагдах ханз: 84 → **90+**.
- Ханз сонгохоос detail харах хүртэлх navigation: **1 route → 0 route**.
- Back/refresh дараа filter/selection хадгалагдах: **тийм**.
- Mobile horizontal overflow: **0**.
- N1 1,754 render: target **<200 ms** (хэмжилтээр).
- Англи compound `MN` гэж харагдах: **0**.
- `public/data` файлын өөрчлөлт: **0**.

## 12. Санал болгож буй эхний scope

Хэрэв нэг Phase-д хийх бол **K1 + K2-ын URL/selection** хэсгийг л авна:

1. `view=grid` dense grid
2. quick panel
3. `sel` URL state
4. lazy strokes
5. N2/N1 performance check

`K3` (compound quality) нь тусдаа жижиг Phase байх нь дээр, учир нь энэ нь Phase 38-ын review workflow-той шууд холбоотой.

## 13. Шийдвэр

- **Default:** desktop дээр нягт grid; mobile дээр нягт grid + inline quick panel.
- **Хасахгүй:** одоогийн card view, full `KanjiDetail`, `KanjiStudy`, `write` tab.
- **Нэмэхгүй:** шинэ API, шинэ сан, шинэ content schema, автомат орчуулга.
- **Дараагийн алхам:** K1-ийг тусдаа implementation phase болгож, эхлээд `KanjiDenseGrid` + `KanjiQuickPanel` прототип хийх.
