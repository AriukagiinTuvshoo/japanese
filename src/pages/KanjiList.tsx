import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate, useQuery } from "../lib/router";
import { useStore } from "../lib/store";
import { loadKanji, loadStrokes } from "../lib/data";
import type { Kanji, Level, StrokeMap } from "../lib/types";
import { LEVEL_LABEL, MQ_LABEL } from "../lib/text";
import { cardStage } from "../lib/srs";
import {
  filterKanji,
  parseKanjiExplorerQuery,
  selectedKanji,
  sortKanji,
  type KanjiView,
} from "../lib/kanjiExplorer";
import { Button, Card, Empty, Input, LevelBadge, Pager, Select, Spinner, Tabs } from "../components/ui";
import { ui } from "../lib/i18n";
import { KanjiStudy } from "../components/KanjiStudy";
import { KanjiDenseGrid } from "../components/KanjiDenseGrid";
import { KanjiQuickPanel } from "../components/KanjiQuickPanel";

const PER_PAGE = 84;
// N1 has ~1,750 kanji; rendering all of them in one commit blocks the main
// thread for ~800ms. The grid renders the first chunk and expands on demand.
const GRID_CHUNK = 400;

export default function KanjiList() {
  const { query, set } = useQuery();
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const level = (query.level as Level) || (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current);
  const tab = (query.tab as string) || "browse";
  const { q, rad, state, sort, view, sel, page } = parseKanjiExplorerQuery(query);

  const [items, setItems] = useState<Kanji[] | null>(null);
  const [strokes, setStrokes] = useState<StrokeMap | null>(null);
  const [gridAll, setGridAll] = useState(false);
  /* Радикал чипүүд баруун зах руу халихгүй — илүүг товчоор дэлгэнэ. */
  const [showAllRadicals, setShowAllRadicals] = useState(false);

  useEffect(() => {
    setItems(null);
    loadKanji(level).then(setItems);
  }, [level]);

  // Stroke data is only needed by the study session. Browsing 400 kanji does
  // not need the full stroke payload.
  useEffect(() => {
    if (tab !== "study") {
      setStrokes(null);
      return;
    }
    loadStrokes(level).then(setStrokes);
  }, [level, tab]);

  useEffect(() => {
    if (items && sel && !items.some((k) => k.k === sel)) {
      set({ sel: undefined }, { replace: true });
    }
  }, [items, sel, set]);

  const radicals = useMemo(() => {
    if (!items) return [];
    const counts = new Map<string, number>();
    for (const k of items) if (k.rad) counts.set(k.rad, (counts.get(k.rad) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24);
  }, [items]);

  const filtered = useMemo(
    () => sortKanji(filterKanji(items ?? [], { q, rad, state }, doc.srs, doc.favorites), sort),
    [items, q, rad, state, sort, doc.srs, doc.favorites],
  );

  const RADICAL_LIMIT = 10;
  const visibleRadicals = useMemo(() => {
    if (showAllRadicals) return radicals;
    const head = radicals.slice(0, RADICAL_LIMIT);
    const active = radicals.find(([r]) => r === rad);
    return active && !head.includes(active) ? [...head, active] : head;
  }, [radicals, showAllRadicals, rad]);

  // A new level/filter/sort starts from the first chunk again.
  useEffect(() => {
    setGridAll(false);
  }, [level, q, rad, state, sort]);

  const selected = selectedKanji(items ?? [], sel);
  const selectedIndex = sel ? filtered.findIndex((k) => k.k === sel) : -1;
  const gridLimit = gridAll
    ? filtered.length
    : Math.min(filtered.length, Math.max(GRID_CHUNK, selectedIndex + 1));
  const gridItems = gridLimit < filtered.length ? filtered.slice(0, gridLimit) : filtered;
  const pages = view === "cards" ? Math.ceil(filtered.length / PER_PAGE) : 1;
  const currentPage = Math.min(page, Math.max(1, pages));
  const pageItems = view === "cards"
    ? filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE)
    : filtered;
  const learned = items?.filter((k) => doc.srs[k.k]).length ?? 0;
  const hasFilters = Boolean(q || rad !== "all" || state !== "all" || sort !== "freq");

  const setView = (next: KanjiView) => {
    set({ view: next === "grid" ? undefined : next, page: undefined }, { replace: true });
  };

  const select = (k: Kanji) => {
    set({ sel: k.k }, { replace: true });
  };

  const clearFilters = () => {
    set({
      q: undefined, rad: undefined, state: undefined, sort: undefined, page: undefined, sel: undefined,
    }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-jp text-caption tracking-[0.3em] text-shu-500">漢字帳</p>
          <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.kanji}</h1>
          <p className="mt-1.5 text-body-sm text-sumi-600">
            {LEVEL_LABEL[language][level]} ({level}) · {items ? t.kanjiCountN(items.length) : "…"} · {learned} {t.studiedUnit}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => set({ tab: "write" })}>筆 {t.writeTab}</Button>
          <Button onClick={() => set({ tab: "study" })}>学 {t.studyBtn2}</Button>
        </div>
      </div>

      <Tabs value={tab} onChange={(value) => set({ tab: value })}
        items={[
          { id: "browse", label: t.listTab, icon: "一", badge: filtered.length || undefined },
          { id: "study", label: t.studySessionTab, icon: "学" },
          { id: "write", label: t.writeTab, icon: "筆" },
        ]} />

      {tab === "study" && <KanjiStudy level={level} items={items ?? []} strokes={strokes ?? {}} />}
      {tab === "write" && (
        <Card>
          <p className="text-body-sm font-extrabold">{t.writeTab}</p>
          <p className="mt-1.5 text-small leading-relaxed text-sumi-600">
            {t.writePitchBody}
          </p>
          <div className="mt-4 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {(items ?? []).slice(0, 96).map((k) => (
              <a key={k.k} href={href("write", k.k)}
                className="grid aspect-square place-items-center rounded-lg bg-white/70 font-mincho text-subhead font-bold transition hover:-translate-y-0.5 hover:bg-shu-50">
                {k.k}
              </a>
            ))}
          </div>
        </Card>
      )}

      {tab === "browse" && (
        <>
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input value={q} onChange={(value) => set({ q: value || undefined, page: undefined }, { replace: true })}
                placeholder={t.kanjiSearchPh} icon="🔎" className="min-w-[200px] flex-1" />
              <Select value={sort} onChange={(value) => set({ sort: value, page: undefined })}
                options={[
                  { id: "freq", label: t.sortFreq },
                  { id: "stroke", label: t.sortStroke },
                  { id: "grade", label: t.sortGrade },
                  { id: "level", label: t.sortLevel },
                ]} />
              <Select value={state} onChange={(value) => set({ state: value === "all" ? undefined : value, page: undefined })}
                options={[
                  { id: "all", label: t.stateAll },
                  { id: "new", label: t.stateNew },
                  { id: "learning", label: t.stateLearning },
                  { id: "review", label: t.stateReview },
                  { id: "mastered", label: t.stateMastered },
                  { id: "fav", label: t.stateFav },
                ]} />
              <div className="flex items-center rounded-xl bg-sumi-900/5 p-1" role="group" aria-label={t.listTab}>
                {(["grid", "cards"] as const).map((mode) => (
                  <button key={mode} type="button" onClick={() => setView(mode)} aria-pressed={view === mode}
                    className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition",
                      view === mode ? "bg-white text-sumi-900 shadow-sm" : "text-sumi-600 hover:text-sumi-900")}>
                    {mode === "grid" ? `一 ${t.gridView}` : `▦ ${t.cardView}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-caption text-sumi-600">
              <span className="font-bold text-sumi-800">{t.kanjiCountN(filtered.length)}</span>
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="rounded-lg bg-sumi-900/5 px-2 py-1 font-bold text-sumi-600 hover:text-sumi-900">
                  × {t.clearFilters}
                </button>
              )}
              <span className="ml-auto font-mono text-caption text-sumi-600">{view === "grid" ? "GRID" : `PAGE ${currentPage}/${Math.max(1, pages)}`}</span>
            </div>

            {radicals.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t.radicalLabel}>
                <button type="button" onClick={() => set({ rad: undefined, page: undefined })}
                  aria-pressed={rad === "all"}
                  className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition",
                    rad === "all" ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600")}>
                  {t.allRadicals}
                </button>
                {visibleRadicals.map(([r, count]) => (
                  <button key={r} type="button" onClick={() => set({ rad: r, page: undefined })}
                    aria-pressed={rad === r}
                    className={cn("flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-caption font-bold transition",
                      rad === r ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}>
                    <span className="font-mincho text-body-sm">{r}</span>
                    <span className="tabnum font-semibold">{count}</span>
                  </button>
                ))}
                {radicals.length > RADICAL_LIMIT && (
                  <button type="button" onClick={() => setShowAllRadicals((v) => !v)} aria-expanded={showAllRadicals}
                    className="rounded-lg border border-sumi-900/15 px-2.5 py-1.5 text-caption font-bold text-sumi-600 transition hover:border-sumi-900/30 hover:text-sumi-900">
                    {showAllRadicals ? t.fewerFilters : t.moreFilters(radicals.length - RADICAL_LIMIT)}
                  </button>
                )}
              </div>
            )}
          </Card>

          {!items && <Spinner label={t.loadingKanji} lang={language} />}
          {items && filtered.length === 0 && <Empty icon="無" title={t.noHits} />}

          {items && filtered.length > 0 && (
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0">
                {view === "grid" ? (
                  <KanjiDenseGrid items={gridItems} selected={sel} onSelect={select} onOpen={(k) => navigate(href("kanji", k.k))} />
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                    {pageItems.map((k) => <KanjiTile key={k.k} k={k} />)}
                  </div>
                )}
                {view === "cards" && <Pager page={currentPage} pages={pages} onPage={(next) => set({ page: next === 1 ? undefined : next })} />}
                {view === "grid" && gridLimit < filtered.length && (
                  <div className="mt-4 flex justify-center">
                    <Button variant="outline" onClick={() => setGridAll(true)}>
                      ＋ {t.showAllKanji(filtered.length)}
                    </Button>
                  </div>
                )}
                {view === "grid" && (
                  <p className="mt-3 text-center text-caption text-sumi-600">
                    {gridLimit < filtered.length
                      ? t.chunkedKanjiHint(gridLimit, filtered.length)
                      : t.kanjiCountN(filtered.length)} · {t.selectKanjiHint}
                  </p>
                )}
              </div>

              <aside
                className={cn(
                  "self-start",
                  selected
                    ? "quick-sheet-h fixed inset-x-0 bottom-0 z-50 overflow-y-auto border-t border-sumi-900/10 bg-washi-50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-float sm:px-6 kanji-aside-h xl:sticky xl:left-auto xl:right-auto xl:bottom-auto xl:top-20 xl:z-0 xl:overflow-visible xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none"
                    : "hidden xl:block",
                )}
              >
                {selected ? (
                  <KanjiQuickPanel k={selected} onClose={() => set({ sel: undefined }, { replace: true })} />
                ) : (
                  <Card className="p-5">
                    <p className="font-jp text-caption tracking-[0.2em] text-shu-500">漢字</p>
                    <p className="mt-1.5 text-body-sm font-extrabold text-sumi-800">{t.selectKanjiPrompt}</p>
                    <p className="mt-2 text-small leading-relaxed text-sumi-600">{t.selectKanjiHint}</p>
                  </Card>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function KanjiTile({ k }: { k: Kanji }) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const card = doc.srs[k.k];
  const stage = cardStage(card);
  const mq = MQ_LABEL[language][k.mq];
  return (
    <a href={href("kanji", k.k)} className="card-flat group relative flex flex-col p-3.5 transition hover:-translate-y-0.5 hover:border-shu-300">
      <div className="flex items-start justify-between">
        <span className="font-mincho text-[2.6rem] font-bold leading-none text-sumi-900">{k.k}</span>
        <div className="flex flex-col items-end gap-1">
          <LevelBadge level={k.lvl} size="sm" />
          <span className="font-mono text-caption text-sumi-600">{k.s}画</span>
        </div>
      </div>
      <p className="mt-2.5 line-clamp-1 text-small font-bold text-sumi-800">{language === "en" ? (k.en.join(", ") || k.mn.join(", ")) : (k.mn.join(", ") || k.en.join(", "))}</p>
      <p className="mt-1 line-clamp-1 font-jp text-caption text-sumi-600">
        {k.on.slice(0, 2).join("・")}{k.kun.length ? ` / ${k.kun.slice(0, 2).join("・")}` : ""}
      </p>
      <div className="mt-2.5 flex items-center gap-1.5">
        <span className={cn("h-1.5 w-1.5 rounded-full",
          stage.tone === "matcha" ? "bg-matcha-500" : stage.tone === "ai" ? "bg-ai-500" : stage.tone === "kin" ? "bg-kin-400" : "bg-sumi-300")} />
        <span className="text-caption font-bold text-sumi-600">{language === "en" ? stage.en : stage.mn}</span>
        {mq.tone !== "matcha" && <span className="ml-auto text-caption text-sumi-500" title={mq.text}>◐</span>}
      </div>
    </a>
  );
}
