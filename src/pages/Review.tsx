import { useEffect, useMemo, useState } from "react";
import { useQuery } from "../lib/router";
import { useStore } from "../lib/store";
import { loadFullData, shuffle } from "../lib/data";
import type { Kanji, Level, Vocab } from "../lib/types";
import { dueCards, leechCards, memoryStats } from "../lib/srs";
import { activeMistakes } from "../lib/mistakes";
import { Empty, Spinner, Tabs } from "../components/ui";
import { Session, vocabToItem, kanjiToItem, grammarToItem, type SessionItem } from "../components/Session";
import { ui } from "../lib/i18n";

type Mode = "due" | "weak" | "new" | "fav" | "mistakes" | "leech";

export default function Review() {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const { query, set } = useQuery();
  const mode = (query.mode as Mode) || "due";
  const [items, setItems] = useState<SessionItem[] | null>(null);
  const [limit, setLimit] = useState(mode === "leech" ? 12 : 25);
  /* Тоог таб дээр харуулахын тулд контентоос бодно — «Сул карт»,
     «Шинэ үг» хоёр өмнө тоогүй байсан тул бусадтай зөрүүтэй байв. */
  const [counts, setCounts] = useState<{ weak: number; newWords: number }>({ weak: 0, newWords: 0 });
  const level: Level = (query.level as Level) || (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current);

  const due = useMemo(() => dueCards(doc.srs), [doc.srs]);
  const leeches = useMemo(() => leechCards(doc.srs), [doc.srs]);
  const mem = useMemo(() => memoryStats(doc.srs), [doc.srs]);

  useEffect(() => {
    setItems(null);
    let alive = true;
    loadFullData().then((data) => {
      if (!alive) return;
      const out: SessionItem[] = [];
      const grammarById = new Map(data.grammar.map((g) => [g.id, g]));
      const pushVocab = (v: Vocab) => out.push(vocabToItem(v, "jp-mn", language));
      const pushKanji = (k: Kanji) => out.push(kanjiToItem(k, "jp-mn", language));
      /* SRS түлхүүр нь үг, ханз эсвэл `g:<дүрэм>` байж болно. */
      const pushKey = (id: string) => {
        const g = id.startsWith("g:") ? grammarById.get(id.slice(2)) : undefined;
        if (g) { out.push(grammarToItem(g, "jp-mn", language)); return true; }
        const v = data.byId.get(id);
        if (v) { pushVocab(v); return true; }
        const k = data.kanjiByChar.get(id);
        if (k) { pushKanji(k); return true; }
        return false;
      };

      if (mode === "due") {
        for (const [id] of due) pushKey(id);
      } else if (mode === "weak") {
        const weak = Object.entries(doc.srs)
          .filter(([, c]) => (c.st < 6 && c.n > 0) || c.l > 1)
          .sort((a, b) => a[1].st - b[1].st)
          .slice(0, 60);
        for (const [id] of weak) pushKey(id);
      } else if (mode === "leech") {
        for (const [id] of leeches) pushKey(id);
      } else if (mode === "new") {
        const pool = shuffle(data.vocabByLevel[level].filter((v) => !doc.srs[v.id])).slice(0, limit);
        pool.forEach(pushVocab);
      } else if (mode === "fav") {
        for (const id of doc.favorites) pushKey(id);
      } else if (mode === "mistakes") {
        for (const m of activeMistakes(doc.mistakes).slice(0, 60)) pushKey(m.id);
      }
      setItems(out.slice(0, limit));
      setCounts({
        weak: Object.values(doc.srs).filter((c) => (c.st < 6 && c.n > 0) || c.l > 1).length,
        newWords: data.vocabByLevel[level].filter((v) => !doc.srs[v.id]).length,
      });
    });
    return () => { alive = false; };
  }, [mode, due, leeches, doc.srs, doc.favorites, doc.mistakes, limit, level, language]);

  /* Санал болгож буй картын тоо — зөвхөн хугацаа хэтэрсэн нь анхааруулах улаан,
     бусад нь төвийг сахисан тоо. */
  const modes: { id: Mode; label: string; badge?: number; badgeTone?: "shu" | "sumi" }[] = [
    { id: "due", label: t.dueTab, badge: due.length, badgeTone: "shu" },
    { id: "weak", label: t.weakTab, badge: counts.weak, badgeTone: "sumi" },
    { id: "new", label: t.newTab, badge: counts.newWords, badgeTone: "sumi" },
    { id: "fav", label: t.favTab, badge: doc.favorites.length, badgeTone: "sumi" },
    { id: "mistakes", label: t.mistakesTab, badge: activeMistakes(doc.mistakes).length, badgeTone: "sumi" },
    { id: "leech", label: t.leechTab, badge: leeches.length, badgeTone: "sumi" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-jp text-caption tracking-[0.3em] text-shu-500">間隔反復</p>
          <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.reviewShort} (SRS)</h1>
          <p className="mt-1.5 text-body-sm text-sumi-600">
            {t.reviewSub(due.length, Object.keys(doc.srs).length.toLocaleString())}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[
          { l: t.dueTab, v: due.length, tone: "shu" as const },
          { l: t.todayReviewed, v: Object.values(doc.srs).filter((c) => c.last >= new Date().setHours(0, 0, 0, 0)).length, tone: "matcha" as const },
          { l: t.masteredStat, v: mem.mastered, tone: "ai" as const },
          { l: t.totalReviewsStat, v: mem.reviews, tone: "kin" as const },
        ].map((x) => (
          <div key={x.l} className="card-flat px-4 py-3.5">
            <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{x.l}</p>
            <p className="mt-1 font-mono text-heading font-extrabold tabnum leading-none"
              style={{ color: `var(--color-${x.tone}-600)` }}>{x.v.toLocaleString()}</p>
          </div>
        ))}
      </div>

      <Tabs value={mode} onChange={(m) => set({ mode: m })} items={modes} />

      {/* Аль табд түвшний шүүлт үйлчилж байгааг тодорхой хэлнэ. */}
      <p className="-mt-2 text-caption leading-relaxed text-sumi-600">
        {mode === "new" ? t.scopeNewLevel(level) : t.scopeAllLevels}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-3 text-small font-bold text-sumi-600">
          {t.sessionLimit}
          <input type="range" min={10} max={100} step={5} value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="w-40" />
          <span className="font-mono tabnum">{limit}</span>
        </label>
        {mode === "leech" && (
          <span className="text-caption text-sumi-600">{t.leechCountLabel(leeches.length)}</span>
        )}
      </div>

      {!items && <Spinner label={t.preparingCards} lang={language} />}

      {items && items.length === 0 && (
        <Empty
          icon="空"
          title={mode === "due" ? t.emptyDue : t.emptyCards}
          sub={mode === "due"
            ? t.emptyDueSub
            : mode === "fav" ? t.emptyFavSub
            : mode === "mistakes" ? t.emptyMistSub
            : mode === "leech" ? t.leechCountLabel(0)
            : t.emptyOther}
        />
      )}

      {items && items.length > 0 && <Session items={items} onExit={() => set({ mode: "" })} />}
    </div>
  );
}
