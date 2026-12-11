import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate, useQuery } from "../lib/router";
import { useStore } from "../lib/store";
import { loadVocab } from "../lib/data";
import type { Level, PosType, Vocab } from "../lib/types";
import { LEVELS } from "../lib/types";
import { LEVEL_LABEL, MQ_LABEL, TYPE_LABEL, toRomaji } from "../lib/text";
import { topicLabel, ui, vocabMeaning, vocabTopic, type VocabTopic } from "../lib/i18n";
import { cardStage, dueCards, retrievability } from "../lib/srs";
import { matchesExplorerState, type ExplorerState } from "../lib/explorer";
import {
  Bar, Button, Card, Chip, Empty, Input, Pager, Select, SpeakButton, Spinner, Tabs,
} from "../components/ui";
import { SessionSetup } from "../components/Session";
import { WordNetwork } from "../components/WordNetwork";

const PER_PAGE = 60;

export default function Vocabulary() {
  const { query, set } = useQuery();
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const level = (query.level as Level) || (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current);
  const tab = (query.tab as string) || "browse";
  /* `quick=3` — нүүрээс шууд 3 карт турших (тохиргоогүй). */
  const quick = Number(query.quick) || 0;

  const [words, setWords] = useState<Vocab[] | null>(null);
  const [q, setQ] = useState("");
  const [type, setType] = useState<PosType | "all">("all");
  const [topic, setTopic] = useState<VocabTopic | "all">("all");
  const [state, setState] = useState<ExplorerState>("all");
  const [sort, setSort] = useState<"level" | "freq" | "kana" | "random">("level");
  const [page, setPage] = useState(1);
  /* Чипүүд баруун зах руу халихгүй — илүүг товчоор дэлгэнэ. */
  const [showAllTypes, setShowAllTypes] = useState(false);
  const [showAllTopics, setShowAllTopics] = useState(false);
  /* Суралцах сесс идэвхтэй эсэх — идэвхтэй үед хуудасны толгой/табуудыг нууна. */
  const [studying, setStudying] = useState(false);

  useEffect(() => {
    setWords(null);
    loadVocab(level).then(setWords);
    setPage(1);
  }, [level]);

  const filtered = useMemo(() => {
    if (!words) return [];
    let out = words;
    const needle = q.trim().toLowerCase();
    if (needle) {
      const kana = needle;
      out = out.filter((v) =>
        v.w.includes(needle) || v.r.includes(kana) || v.rm.includes(needle) ||
        v.en.some((e) => e.toLowerCase().includes(needle)) ||
        v.mn?.some((m) => m.toLowerCase().includes(needle)) ||
        toRomaji(v.r).includes(needle),
      );
    }
    if (type !== "all") out = out.filter((v) => v.t === type);
    if (topic !== "all") out = out.filter((v) => vocabTopic(v) === topic);
    if (state !== "all") {
      out = out.filter((v) => matchesExplorerState(v.id, doc.srs, doc.favorites, state));
    }
    if (sort === "random") out = out.slice().sort(() => Math.random() - 0.5);
    else if (sort === "kana") out = out.slice().sort((a, b) => a.r.localeCompare(b.r, "ja"));
    return out;
  }, [words, q, type, topic, state, sort, doc.srs, doc.favorites]);

  const pages = Math.ceil(filtered.length / PER_PAGE);
  const shown = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const levelDue = useMemo(
    () => (words ? dueCards(doc.srs).filter(([id]) => words.some((w) => w.id === id)).length : 0),
    [words, doc.srs],
  );

  const typeCounts = useMemo(() => {
    if (!words) return {};
    const m: Record<string, number> = {};
    for (const w of words) m[w.t] = (m[w.t] ?? 0) + 1;
    return m;
  }, [words]);
  const topicCounts = useMemo(() => {
    const m: Partial<Record<VocabTopic, number>> = {};
    for (const w of words ?? []) { const key = vocabTopic(w); m[key] = (m[key] ?? 0) + 1; }
    return m;
  }, [words]);

  const TYPE_LIMIT = 5;
  const TOPIC_LIMIT = 6;
  const typeChips = useMemo(() => (Object.keys(TYPE_LABEL[language]) as PosType[])
    .filter((k) => typeCounts[k])
    .map((k) => ({ id: k, label: TYPE_LABEL[language][k], count: typeCounts[k] ?? 0 })), [language, typeCounts]);
  const topicChips = useMemo(() => (Object.keys(topicLabel[language]) as VocabTopic[])
    .filter((key) => topicCounts[key])
    .map((key) => ({ id: key, label: topicLabel[language][key], count: topicCounts[key] ?? 0 })), [language, topicCounts]);
  /* Сонгосон чип дэлгэгдээгүй ч нуугдаж болохгүй. */
  const visibleTypes = useMemo(() => {
    if (showAllTypes) return typeChips;
    const head = typeChips.slice(0, TYPE_LIMIT);
    const active = typeChips.find((c) => c.id === type);
    return active && !head.includes(active) ? [...head, active] : head;
  }, [typeChips, showAllTypes, type]);
  const visibleTopics = useMemo(() => {
    if (showAllTopics) return topicChips;
    const head = topicChips.slice(0, TOPIC_LIMIT);
    const active = topicChips.find((c) => c.id === topic);
    return active && !head.includes(active) ? [...head, active] : head;
  }, [topicChips, showAllTopics, topic]);

  return (
    <div className="space-y-6">
      {/* Сесс идэвхтэй үед зөвхөн карт, прогресс, гарах товч үлдэнэ —
          давхардсан горимын табууд болон үйлдлийн товчнууд нуугдана. */}
      {!studying && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-jp text-caption tracking-[0.3em] text-shu-500">単語帳</p>
              <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.vocab}</h1>
              <p className="mt-1.5 text-body-sm text-sumi-600">
                {LEVEL_LABEL[language][level]} ({level}) · {words ? `${words.length.toLocaleString()} ${t.wordsUnit}` : "…"}
                {levelDue > 0 && <> · <span className="font-bold text-shu-600">{levelDue} {t.toReview}</span></>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => navigate(`review?level=${level}`)}>復 {t.reviewBtn}</Button>
              <Button onClick={() => set({ tab: "learn" })}>語 {t.learnBtn}</Button>
            </div>
          </div>

          <Tabs
            value={tab}
            onChange={(v) => set({ tab: v })}
            items={[
              { id: "browse", label: t.listTab, icon: "一", badge: filtered.length || undefined, badgeTone: "sumi" },
              { id: "learn", label: t.learnTab, icon: "学" },
              { id: "network", label: t.networkTab, icon: "網" },
              { id: "stats", label: t.statsTab, icon: "統" },
            ]}
          />
        </>
      )}

      {tab === "learn" && (
        <SessionSetup
          kind="vocab"
          level={level}
          quick={quick || undefined}
          onActiveChange={setStudying}
        />
      )}

      {tab === "network" && <WordNetwork level={level} />}

      {tab === "stats" && words && <LevelStats words={words} />}

      {tab === "browse" && (
        <>
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchIn} icon="🔎" className="min-w-[220px] flex-1" />
              <Select
                value={sort}
                onChange={(v) => setSort(v)}
                options={[
                  { id: "level", label: t.sortSource },
                  { id: "kana", label: t.sortKana },
                  { id: "random", label: t.sortRandom },
                ]}
              />
              <Select
                value={state}
                onChange={(v) => { setState(v); setPage(1); }}
                options={[
                  { id: "all", label: t.stateAll },
                  { id: "new", label: t.stateNew },
                  { id: "learning", label: t.stateLearning },
                  { id: "review", label: t.stateReview },
                  { id: "mastered", label: t.stateMastered },
                  { id: "fav", label: t.stateFav },
                ]}
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t.filterByType}>
              <button
                onClick={() => { setType("all"); setPage(1); }}
                aria-pressed={type === "all"}
                className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition",
                  type === "all" ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}
              >
                {t.all} <span className="tabnum font-semibold">{words?.length ?? 0}</span>
              </button>
              {visibleTypes.map((c) => (
                <button
                  key={c.id}
                  onClick={() => { setType(c.id); setPage(1); }}
                  aria-pressed={type === c.id}
                  className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition",
                    type === c.id ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}
                >
                  {c.label} <span className="tabnum font-semibold">{c.count}</span>
                </button>
              ))}
              {typeChips.length > TYPE_LIMIT && (
                <button
                  type="button"
                  onClick={() => setShowAllTypes((v) => !v)}
                  aria-expanded={showAllTypes}
                  className="rounded-lg border border-sumi-900/15 px-2.5 py-1.5 text-caption font-bold text-sumi-600 transition hover:border-sumi-900/30 hover:text-sumi-900"
                >
                  {showAllTypes ? t.fewerFilters : t.moreFilters(typeChips.length - TYPE_LIMIT)}
                </button>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-sumi-900/8 pt-3" role="group" aria-label={t.filterByTopic}>
              <button onClick={() => { setTopic("all"); setPage(1); }}
                aria-pressed={topic === "all"}
                className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition", topic === "all" ? "bg-shu-500 text-white" : "bg-shu-50 text-shu-700")}>
                {t.allTopics}
              </button>
              {visibleTopics.map((c) => (
                <button key={c.id} onClick={() => { setTopic(c.id); setPage(1); }}
                  aria-pressed={topic === c.id}
                  className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition", topic === c.id ? "bg-shu-500 text-white" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}>
                  {c.label} <span className="tabnum font-semibold">{c.count}</span>
                </button>
              ))}
              {topicChips.length > TOPIC_LIMIT && (
                <button
                  type="button"
                  onClick={() => setShowAllTopics((v) => !v)}
                  aria-expanded={showAllTopics}
                  className="rounded-lg border border-sumi-900/15 px-2.5 py-1.5 text-caption font-bold text-sumi-600 transition hover:border-sumi-900/30 hover:text-sumi-900"
                >
                  {showAllTopics ? t.fewerFilters : t.moreFilters(topicChips.length - TOPIC_LIMIT)}
                </button>
              )}
            </div>
          </Card>

          {!words && <Spinner label={t.loadingVocab} />}

          {words && shown.length === 0 && (
            <Empty icon="無" title={t.noResults} sub={t.noResultsSub} />
          )}

          {shown.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((v) => <WordRow key={v.id} v={v} />)}
            </div>
          )}

          <Pager page={page} pages={pages} onPage={setPage} />
          {pages > 1 && <p className="text-center text-caption text-sumi-600">{t.totalWords(filtered.length.toLocaleString())}</p>}
        </>
      )}
    </div>
  );
}

export function WordRow({ v }: { v: Vocab }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const card = doc.srs[v.id];
  const stage = cardStage(card);
  const fav = doc.favorites.includes(v.id);
  const mq = MQ_LABEL[language][v.mq];

  return (
    <div className="card-flat group relative flex items-start gap-3 p-3.5 transition hover:-translate-y-0.5 hover:border-shu-300">
      <a href={href("vocab", v.id)} className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-jp text-subhead font-bold leading-tight text-sumi-900">{v.w}</span>
          <span className="truncate font-jp text-caption text-sumi-600">{v.r !== v.w ? v.r : ""}</span>
        </div>
        <p className="mt-1 line-clamp-2 text-small leading-snug text-sumi-700">
          <span className={!v.mn?.length && language === "mn" ? "text-kin-600" : undefined}>{vocabMeaning(v, language)}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Chip tone="sumi" className="!px-1.5 !py-0.5 !text-caption">{TYPE_LABEL[language][v.t]}</Chip>
          <span className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-caption font-bold",
            stage.tone === "matcha" ? "bg-matcha-50 text-matcha-600"
              : stage.tone === "ai" ? "bg-ai-50 text-ai-600"
                : stage.tone === "kin" ? "bg-kin-50 text-kin-600" : "bg-sumi-900/5 text-sumi-600")}>
            {language === "en" ? stage.en : stage.mn}
          </span>
          {v.tier !== "jlpt" && <Chip tone="kin" className="!px-1.5 !py-0.5 !text-caption" title={t.extendedTip}>{t.extended}</Chip>}
        </div>
      </a>

      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <SpeakButton text={v.w} className="!h-7 !w-7" lang={language} />
        <button
          onClick={() => actions.toggleFavorite(v.id)}
          className={cn("grid h-7 w-7 place-items-center rounded-lg border text-small transition",
            fav ? "border-kin-200 bg-kin-50 text-kin-500" : "border-sumi-900/10 bg-white/70 text-sumi-300 hover:text-kin-500")}
          title={t.favAdd}
        >
          ★
        </button>
        {!card && (
          <button
            onClick={() => actions.grade(v.id, 2, { isNew: true, level: v.lvl })}
            className="grid h-7 w-7 place-items-center rounded-lg border border-sumi-900/10 bg-white/70 text-small text-sumi-400 transition hover:border-matcha-400 hover:text-matcha-600"
            title={t.srsAdd}
          >
            +
          </button>
        )}
      </div>
      {mq.tone !== "matcha" && (
        <span
          className={cn("absolute right-0 top-0 h-1.5 w-1.5 rounded-full",
            mq.tone === "kin" ? "bg-kin-400" : "bg-sumi-300")}
          title={mq.text}
        />
      )}
    </div>
  );
}

function LevelStats({ words }: { words: Vocab[] }) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const stats = useMemo(() => {
    let fresh = 0, learning = 0, review = 0, mastered = 0, mature = 0;
    let mnCurated = 0, mnAuto = 0, mnNone = 0;
    let retSum = 0, retN = 0;
    for (const v of words) {
      const c = doc.srs[v.id];
      if (v.mq === "curated") mnCurated++;
      else if (v.mq === "none") mnNone++;
      else mnAuto++;
      const stage = cardStage(c).id;
      if (stage === "new") fresh++;
      else if (stage === "learning") learning++;
      else if (stage === "mastered") mastered++;
      else review++;
      if (c && c.st >= 21) mature++;
      if (c && c.n > 0) { retSum += retrievability(c); retN++; }
    }
    return { fresh, learning, review, mastered, mature, mnCurated, mnAuto, mnNone, retention: retN ? retSum / retN : 0 };
  }, [words, doc.srs]);

  const total = words.length;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <p className="text-body-sm font-extrabold">{t.studyStatus}</p>
        <div className="mt-4 space-y-3.5">
          {[
            { l: t.freshRow, v: stats.fresh, tone: "sumi" as const },
            { l: t.learningRow, v: stats.learning, tone: "kin" as const },
            { l: t.reviewRow, v: stats.review, tone: "ai" as const },
            { l: t.masteredRow, v: stats.mastered, tone: "matcha" as const },
          ].map((r) => (
            <div key={r.l}>
              <div className="flex items-baseline justify-between">
                <span className="text-small font-bold text-sumi-700">{r.l}</span>
                <span className="font-mono text-small font-bold tabnum text-sumi-600">{r.v.toLocaleString()} · {Math.round((r.v / total) * 100)}%</span>
              </div>
              <Bar value={r.v / total} tone={r.tone} className="mt-1.5" height={7} />
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-xl bg-sumi-900/4 px-3.5 py-3 text-small text-sumi-600">
          {t.avgRet} <strong className="font-mono tabnum">{Math.round(stats.retention * 100)}%</strong>
        </div>
      </Card>

      <Card>
        <p className="text-body-sm font-extrabold">{t.mnStatusTitle}</p>
        <p className="mt-1 text-small leading-relaxed text-sumi-600">
          {t.mnPolicy}
        </p>
        <div className="mt-4 space-y-3">
          {[
            { l: t.rowCurated, v: stats.mnCurated, tone: "matcha" as const },
            { l: t.rowAuto, v: stats.mnAuto, tone: "kin" as const },
            { l: t.rowNone, v: stats.mnNone, tone: "sumi" as const },
          ].map((r) => (
            <div key={r.l}>
              <div className="flex items-baseline justify-between">
                <span className="text-small font-bold text-sumi-700">{r.l}</span>
                <span className="font-mono text-small font-bold tabnum text-sumi-600">{r.v.toLocaleString()}</span>
              </div>
              <Bar value={r.v / total} tone={r.tone} className="mt-1.5" height={7} />
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-xl border border-ai-100 bg-ai-50/60 px-3.5 py-3 text-small leading-relaxed text-ai-700">
          {t.improvePre}<a href={href("admin")} className="font-bold underline underline-offset-4">{t.improveLink}</a>{t.improvePost}
        </div>
      </Card>
    </div>
  );
}

/** Түвшний бүх үгийг SRS-д бөөнөөр нэмэх. */
export function BulkAdd({ words, level }: { words: Vocab[]; level: Level }) {
  const { actions, doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const missing = words.filter((w) => !doc.srs[w.id]);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={!missing.length}
      onClick={() => {
        const first = missing.slice(0, doc.profile.newPerDay * 3);
        first.forEach((w) => actions.grade(w.id, 2, { isNew: true, level: w.lvl }));
        navigate(`review?level=${level}`);
      }}
    >
      {t.bulkAdd(Math.min(missing.length, doc.profile.newPerDay * 3))}
    </Button>
  );
}

export { LEVELS };
