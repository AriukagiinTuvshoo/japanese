import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "../utils/cn";
import { href, navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { loadFullData, shuffle } from "../lib/data";
import { GRADES, dueCards, memoryStats, previewIntervals, retrievability, type Grade } from "../lib/srs";
import { binaryToGrade, makeOnce } from "../lib/flashcard";
import type { Direction, GradingMode } from "../lib/doc";
import { MQ_LABEL, TYPE_LABEL, needsReading, stripFurigana } from "../lib/text";
import { MN_PENDING, ui, type Language } from "../lib/i18n";
import { mistakeCounts } from "../lib/deletions";
import type { Grammar, Kanji, Level, Vocab } from "../lib/types";
import {
  Bar, Button, Card, Chip, Furigana, LevelBadge, Ring, SectionTitle, SpeakButton, speak,
} from "./ui";

export type { Direction, GradingMode } from "../lib/doc";
export type SessionKind = "vocab" | "kanji" | "mixed";

export interface SessionItem {
  id: string;
  front: string;
  reading: string;
  back: string[];
  extra?: string;
  kind: "vocab" | "kanji" | "grammar";
  level: Level;
  audio?: string;
  examples?: { ja: string; fg?: string; mn?: string | null; en?: string }[];
  word?: Vocab | Kanji;
}

/* ─────────────── Тохиргоо ─────────────── */
export function SessionSetup({ kind = "vocab", level, quick, onActiveChange }: {
  kind?: SessionKind; level: Level; quick?: number;
  /** Сесс эхлэх/дуусах үед хуудасны chrome-ыг нуух дохио. */
  onActiveChange?: (active: boolean) => void;
}) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const prefs = doc.profile.session;
  const [direction, setDirection] = useState<Direction>(prefs.direction);
  const [count, setCount] = useState(quick ?? prefs.count);
  const [onlyDue, setOnlyDue] = useState(prefs.onlyDue);
  const [grading, setGrading] = useState<GradingMode>(prefs.grading);
  const [run, setRun] = useState<SessionItem[] | null>(null);
  const [loading, setLoading] = useState(false);

  const start = useCallback(async (override?: Partial<{ direction: Direction; count: number; onlyDue: boolean; grading: GradingMode }>) => {
    const o = { direction, count, onlyDue, grading, ...override };
    // Тохиргоог профайлд хадгална — дараагийн удаа ижил тохиргоотой эхэлнэ.
    if (override) { setDirection(o.direction); setGrading(o.grading); }
    actions.patchProfile({ session: { direction: o.direction, count: o.count, onlyDue: o.onlyDue, grading: o.grading } });
    setLoading(true);
    const data = await loadFullData();
    let items: SessionItem[] = [];

    const useVocab = kind === "vocab" || kind === "mixed";
    const useKanji = kind === "kanji" || kind === "mixed";

    const srsDue = new Set(dueCards(doc.srs).map(([id]) => id));
    const studied = doc.profile.newPerDay;

    if (useVocab) {
      const pool = data.vocabByLevel[level];
      const fresh = shuffle(pool.filter((v) => !doc.srs[v.id])).slice(0, o.onlyDue ? 0 : studied);
      const due = pool.filter((v) => srsDue.has(v.id)).slice(0, o.count);
      items.push(...due.map((v) => vocabToItem(v, "jp-mn", language)), ...fresh.map((v) => vocabToItem(v, "jp-mn", language)));
    }
    if (useKanji) {
      const pool = data.kanjiByLevel[level];
      const fresh = shuffle(pool.filter((k) => !doc.srs[k.k])).slice(0, o.onlyDue ? 0 : Math.max(3, Math.round(studied / 2)));
      const due = pool.filter((k) => srsDue.has(k.k)).slice(0, o.count);
      items.push(...due.map((k) => kanjiToItem(k, "jp-mn", language)), ...fresh.map((k) => kanjiToItem(k, "jp-mn", language)));
    }

    if (!items.length) {
      const pool = useVocab ? data.vocabByLevel[level] : data.kanjiByLevel[level];
      items = useVocab
        ? shuffle(pool as Vocab[]).slice(0, o.count).map((v) => vocabToItem(v, "jp-mn", language))
        : shuffle(pool as Kanji[]).slice(0, o.count).map((k) => kanjiToItem(k, "jp-mn", language));
    }

    items = shuffle(items).slice(0, o.count).map((it) => ({ ...it, ...flip(it, o.direction) }));
    setRun(items);
    setLoading(false);
  }, [kind, level, doc.srs, doc.profile.newPerDay, count, onlyDue, direction, language, grading, actions]);

  /* `quick` — нүүрээс «3 карт туршиж үзэх»: тохиргоог алгасаж шууд эхэлнэ. */
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!quick || autoStarted.current) return;
    autoStarted.current = true;
    void start({ count: quick, onlyDue: false, grading: "binary", direction: "jp-mn" });
  }, [quick, start]);

  /* Сесс эхэлсэн/дууссан эсэхийг эцэг хуудсанд мэдэгдэнэ. */
  useEffect(() => {
    onActiveChange?.(!!run);
  }, [run, onActiveChange]);

  if (run) {
    return (
      <Session
        items={run}
        direction={direction}
        grading={grading}
        onExit={() => setRun(null)}
        onFinish={() => {}}
      />
    );
  }

  return (
    <Card>
      <SectionTitle
        jp="学習セッション"
        title={t.sessionTitle}
        sub={t.sessionSub}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <div className="space-y-5">
          <div>
            <p className="text-small font-bold text-sumi-700">{t.directionLabel}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {([
                { id: "jp-mn", title: t.dirJpMn, d: t.dirJpMnD, k: "日蒙" },
                { id: "mn-jp", title: t.dirMnJp, d: t.dirMnJpD, k: "蒙日" },
                { id: "listen", title: t.dirListen, d: t.dirListenD, k: "聴" },
                { id: "write", title: t.dirRead, d: t.dirReadD, k: "読" },
              ] as const).map((o) => (
                <button
                  key={o.id}
                  onClick={() => setDirection(o.id)}
                  className={cn("flex items-center gap-3 rounded-xl border p-3.5 text-left transition",
                    direction === o.id ? "border-shu-400 bg-shu-50" : "border-sumi-900/10 bg-white/70 hover:border-sumi-900/25")}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sumi-900 font-mincho text-body-sm font-bold text-washi-50">{o.k}</span>
                  <span className="min-w-0">
                    <span className="block text-small font-bold text-sumi-900">{o.title}</span>
                    <span className="block text-caption text-sumi-500">{o.d}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-small font-bold text-sumi-700">{t.gradingLabel}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {([
                { id: "binary", title: t.gradingBinary, k: "2" },
                { id: "srs", title: t.gradingSrs, k: "4" },
              ] as const).map((o) => (
                <button
                  key={o.id}
                  onClick={() => setGrading(o.id)}
                  className={cn("flex items-center gap-3 rounded-xl border p-3 text-left transition",
                    grading === o.id ? "border-ai-400 bg-ai-50" : "border-sumi-900/10 bg-white/70 hover:border-sumi-900/25")}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sumi-900 font-mono text-small font-bold text-washi-50">{o.k}</span>
                  <span className="text-small font-bold text-sumi-900">{o.title}</span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-caption leading-relaxed text-sumi-400">{t.gradingHint}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-small font-bold text-sumi-700">{t.cardCount} <span className="font-mono tabnum">{count}</span></span>
              <input type="range" min={5} max={80} step={5} value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-2 w-full" />
            </label>
            <div className="flex items-end">
              <button
                onClick={() => setOnlyDue((v) => !v)}
                className={cn("flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition",
                  onlyDue ? "border-ai-400 bg-ai-50" : "border-sumi-900/10 bg-white/70")}
              >
                <span>
                  <span className="block text-small font-bold text-sumi-800">{t.onlyDue}</span>
                  <span className="block text-caption text-sumi-500">{t.onlyDueSub}</span>
                </span>
                <span className={cn("relative h-6 w-10 shrink-0 rounded-full transition", onlyDue ? "bg-ai-500" : "bg-sumi-900/20")}>
                  <span className={cn("absolute top-1 h-4 w-4 rounded-full bg-white transition-all", onlyDue ? "left-5" : "left-1")} />
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sumi-900/10 bg-white/60 p-4">
          <p className="text-small font-bold text-sumi-700">{t.currentStatus}</p>
          <div className="mt-3 space-y-2 text-small text-sumi-600">
            <Row l={t.overdueRow} v={dueCards(doc.srs).length} tone="shu" />
            <Row l={t.newCardsRow} v={Object.values(doc.srs).filter((c) => c.ph === "new").length} tone="sumi" />
            <Row l={t.stateLearning} v={Object.values(doc.srs).filter((c) => c.ph === "learning" || c.ph === "relearn").length} tone="kin" />
            <Row l={t.level} v={level} tone="ai" />
          </div>
          <Button className="mt-4 w-full" size="lg" onClick={() => void start()} disabled={loading}>
            {loading ? t.preparing : t.startBtn}
          </Button>
          <p className="mt-3 text-caption leading-relaxed text-sumi-400">
            {t.intervalNote}
          </p>
        </div>
      </div>
    </Card>
  );
}

function Row({ l, v, tone }: { l: string; v: number | string; tone: "shu" | "ai" | "kin" | "sumi" }) {
  return (
    <div className="flex items-center justify-between">
      <span>{l}</span>
      <span className={cn("font-mono font-bold tabnum",
        tone === "shu" ? "text-shu-600" : tone === "ai" ? "text-ai-600" : tone === "kin" ? "text-kin-600" : "text-sumi-700")}>
        {typeof v === "number" ? v.toLocaleString() : v}
      </span>
    </div>
  );
}

/* ─────────────── Сесс ─────────────── */
export function Session({
  items, direction = "jp-mn", grading, onExit, onFinish,
}: {
  items: SessionItem[];
  direction?: Direction;
  /** «srs» = 4 түвшин, «binary» = мэднэ / мэдэхгүй. Өгөөгүй бол профайлын тохиргоо. */
  grading?: GradingMode;
  onExit: () => void;
  onFinish?: (r: { total: number; again: number; minutes: number }) => void;
}) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  /* Урд талын «Тусламж» — зөвхөн хүссэн үедээ нээгдэнэ. */
  const [hint, setHint] = useState(false);
  const [mode, setMode] = useState<GradingMode>(grading ?? doc.profile.session.grading);
  /* `quick` сесс нь «2 товч»-оор эхэлдэг — эхний карт руу орохдоо аль хэдийн
     шинэчлэгдсэн prop-ыг авах ёстой (useState зөвхөн mount дээр уншдаг). */
  useEffect(() => {
    if (grading && grading !== mode) setMode(grading);
  }, [grading]);
  const [stats, setStats] = useState({ again: 0, hard: 0, good: 0, easy: 0 });
  const [finished, setFinished] = useState(false);
  const started = useMemo(() => Date.now(), []);
  // Нэг картыг зөвхөн нэг удаа үнэлнэ — давхар дарахад SRS/XP давхар бичигдэхгүй.
  const guard = useRef(makeOnce());
  useEffect(() => {
    guard.current = makeOnce();
  }, [items]);

  const item = items[idx];
  const card = item ? doc.srs[item.id] : undefined;
  const previews = useMemo(() => previewIntervals(card, language), [card, language]);

  /* Сануулга нь хариултыг бүтнээр өгөхгүй — жишээ өгүүлбэрт зориулсан үгийг
     нуух, жишээ байхгүй бол уншлагын эхний тэмдэгтийг л харуулна. */
  const hintCue = useMemo(() => {
    if (!item) return null;
    const target = item.front;
    const ex = item.examples?.[0];
    if (ex && target && ex.ja.includes(target)) {
      return {
        kind: "example" as const,
        text: ex.ja.split(target).join("＿".repeat(Math.max(1, [...target].length))),
      };
    }
    if (item.reading) return { kind: "reading" as const, text: item.reading };
    return null;
  }, [item]);

  const toggleMode = useCallback(() => {
    const next: GradingMode = mode === "binary" ? "srs" : "binary";
    setMode(next);
    actions.patchProfile({ session: { ...doc.profile.session, grading: next } });
  }, [mode, actions, doc.profile.session]);

  const grade = useCallback((g: Grade) => {
    if (!item || !guard.current(item.id)) return;
    actions.grade(item.id, g, { isNew: !card, level: item.level });
    setStats((s) => ({ ...s, [["again", "hard", "good", "easy"][g]]: (s as never as Record<string, number>)[["again", "hard", "good", "easy"][g]] + 1 } as typeof s));
    if (idx + 1 >= items.length) {
      setFinished(true);
      onFinish?.({ total: items.length, again: stats.again + (g === 0 ? 1 : 0), minutes: Math.max(1, Math.round((Date.now() - started) / 60000)) });
    } else {
      setIdx(idx + 1);
      setRevealed(false);
      setHint(false);
    }
  }, [item, card, actions, idx, items.length, onFinish, stats.again, started]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!revealed) setRevealed(true); else grade(2); }
      if (revealed && ["1", "2", "3", "4"].includes(e.key)) grade((Number(e.key) - 1) as Grade);
      // 2 товчны горим: Z = мэдэхгүй (Again), X = мэднэ (Good).
      if (revealed && (e.key === "z" || e.key === "Z")) grade(binaryToGrade("unknown"));
      if (revealed && (e.key === "x" || e.key === "X")) grade(binaryToGrade("know"));
      // H — урд талын сануулгыг нээх/хаах (хариулт харагдахаас өмнө).
      if ((e.key === "h" || e.key === "H") && !revealed) {
        e.preventDefault();
        setHint((v) => !v);
      }
      // R — карт/жишээг дахин сонсох (товч хайхгүйгээр).
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        speak(item?.audio ?? stripFurigana(item?.back.join(" · ") ?? ""), doc.profile.rate);
      }
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, grade, onExit, item, doc.profile.rate]);

  useEffect(() => {
    if (item?.audio && direction === "listen") {
      const timer = setTimeout(() => speak(item.audio!, doc.profile.rate), 300);
      return () => clearTimeout(timer);
    }
  }, [item, direction, doc.profile.rate]);

  if (!item) return <div />;

  if (finished) {
    const total = items.length;
    const acc = (stats.good + stats.easy) / Math.max(1, total);
    return (
      <Card className="card-hero mx-auto max-w-xl text-center">
        <span className="font-mincho text-[3rem] font-bold text-matcha-500">完</span>
        <h2 className="mt-2 text-lead font-extrabold">{t.sessionDone}</h2>
        <p className="mt-1.5 text-body-sm text-sumi-500">{total} {t.cardsUnit} · {Math.max(1, Math.round((Date.now() - started) / 60000))} {t.minutes}</p>
        <div className="mt-5 flex justify-center">
          <Ring value={acc} size={96} stroke={8} tone={acc > 0.8 ? "matcha" : acc > 0.5 ? "kin" : "shu"}>
            <span className="font-mono text-subhead font-extrabold tabnum">{Math.round(acc * 100)}%</span>
          </Ring>
        </div>
        {mode === "binary" ? (
          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="card-flat px-2 py-3">
              <p className="text-caption font-bold text-sumi-500">{t.gradeUnknown}</p>
              <p className="mt-1 font-mono text-reading font-extrabold tabnum">{stats.again}</p>
            </div>
            <div className="card-flat px-2 py-3">
              <p className="text-caption font-bold text-sumi-500">{t.gradeKnow}</p>
              <p className="mt-1 font-mono text-reading font-extrabold tabnum">{stats.good}</p>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-4 gap-2">
            {GRADES.map((g) => (
              <div key={g.g} className="card-flat px-2 py-3">
                <p className="text-caption font-bold text-sumi-500">{language === "en" ? g.en : g.mn}</p>
                <p className="mt-1 font-mono text-reading font-extrabold tabnum">{stats[["again", "hard", "good", "easy"][g.g] as "again"]}</p>
              </div>
            ))}
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={onExit}>{t.retry2}</Button>
          <Button variant="outline" onClick={() => navigate("progress")}>{t.viewProgress}</Button>
          <Button variant="ghost" onClick={() => navigate("home")}>{t.homeShort}</Button>
        </div>
      </Card>
    );
  }

  const backText = item.back;
  const mq = item.word && "mq" in item.word ? MQ_LABEL[language][(item.word as Vocab).mq] : null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center gap-3">
        <Button size="sm" variant="ghost" onClick={onExit}>{t.exitBtn}</Button>
        <div className="min-w-0 flex-1">
          <Bar value={idx / items.length} tone="ai" height={5} />
        </div>
        <button
          onClick={toggleMode}
          title={t.gradingLabel}
          className="shrink-0 rounded-lg border border-sumi-900/10 bg-white/70 px-2 py-1 text-caption font-bold text-sumi-600 transition hover:border-sumi-900/25"
        >
          {mode === "binary" ? t.gradingBinary : t.gradingSrs}
        </button>
        <span className="font-mono text-caption font-bold tabnum text-sumi-500">{idx + 1}/{items.length}</span>
      </div>

      <Card className="card-hero min-h-[300px] p-7">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LevelBadge level={item.level} size="sm" />
            <Chip tone="sumi">{item.kind === "kanji" ? t.kanji : item.kind === "grammar" ? t.grammar : t.wordSg}</Chip>
            {item.word && "t" in item.word && <Chip tone="sumi">{TYPE_LABEL[language][(item.word as Vocab).t]}</Chip>}
          </div>
          {card && (
            <Chip
              tone={retrievability(card) > 0.8 ? "matcha" : retrievability(card) > 0.5 ? "kin" : "shu"}
              className="text-small"
              title={t.recallTitle}
            >
              {t.recallChip}: {Math.round(retrievability(card) * 100)}%
            </Chip>
          )}
        </div>

        <div className="mt-6 grid place-items-center text-center">
          {direction === "listen" ? (
            <button
              onClick={() => speak(item.audio ?? item.front, doc.profile.rate)}
              className="grid h-24 w-24 place-items-center rounded-3xl bg-ai-50 text-[38px] text-ai-600 transition hover:bg-ai-100"
            >
              🔊
            </button>
          ) : frontIsJapanese(direction) ? (
            <p className="font-jp text-[3.4rem] font-bold leading-none text-sumi-900">{item.front}</p>
          ) : (
            <p className="text-title font-extrabold leading-tight text-sumi-900">{item.front}</p>
          )}

          {/* Урд тал нь ханзгүй кана бол уншлага нь ижил мөр — давхар хэвлэхгүй. */}
          {item.reading && (frontIsJapanese(direction) ? revealed && needsReading(item.front, item.reading) : true) && (
            <p className="mt-3 font-jp text-body text-sumi-500">{item.reading}</p>
          )}
          {/* Урд талын фокус тусламгууд — аудио ба сануулга. Хариулт харагдахаас өмнө. */}
          {!revealed && direction !== "listen" && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <SpeakButton text={item.audio ?? item.front} rate={doc.profile.rate} lang={language} />
              {hintCue && (
                <button
                  onClick={() => setHint((v) => !v)}
                  aria-expanded={hint}
                  aria-controls="study-hint"
                  className={cn("min-h-11 rounded-lg border px-3 text-caption font-bold transition",
                    hint ? "border-kin-300 bg-kin-50 text-kin-600" : "border-sumi-900/10 bg-white/70 text-sumi-500 hover:border-kin-300 hover:text-kin-600")}
                >
                  💡 {t.studyHelp}
                </button>
              )}
            </div>
          )}
          {hint && !revealed && hintCue && (
            <div id="study-hint" className="mt-3 w-full max-w-md rounded-xl border border-dashed border-kin-200 bg-kin-50/50 px-4 py-3 text-left">
              <p className="text-caption font-bold uppercase tracking-[0.18em] text-kin-600">
                {hintCue.kind === "example" ? t.studyHintExample : t.studyHintReading}
              </p>
              <p className="mt-1 font-jp text-body leading-relaxed text-sumi-800">
                {hintCue.kind === "example"
                  ? hintCue.text
                  : t.studyReadingHint([...hintCue.text][0] ?? "", [...hintCue.text].length)}
              </p>
            </div>
          )}
        </div>

        {!revealed ? (
          <div className="mt-8 flex justify-center">
            <Button size="lg" onClick={() => setRevealed(true)} autoFocus>{t.revealBtn}</Button>
          </div>
        ) : (
          <div className="mt-6 animate-fade border-t border-sumi-900/8 pt-5">
            <p className="text-center text-heading font-extrabold leading-snug text-sumi-900">
              {backText.join(" · ")}
            </p>
            {item.extra && <p className="mt-2 text-center text-small text-sumi-500">{item.extra}</p>}
            {mq && mq.tone !== "matcha" && (
              <p className="mt-2 text-center text-caption font-bold text-kin-600">
                {mq.text} — <span className="text-sumi-600">{t.srcEnNote}</span>
              </p>
            )}

            {item.examples?.slice(0, 2).map((ex, i) => (
              <div key={i} className="mt-4 rounded-xl bg-sumi-900/[0.035] px-4 py-3">
                <div className="flex items-start gap-3">
                  <Furigana text={ex.fg ?? ex.ja} show={doc.profile.furigana} className="flex-1 text-body font-semibold text-sumi-900" />
                  <SpeakButton text={stripFurigana(ex.ja)} lang={language} />
                </div>
                {(ex.mn || ex.en) && <p className="mt-1.5 text-small text-sumi-600">{language === "en" ? ex.en ?? ex.mn : ex.mn ?? ex.en}</p>}
              </div>
            ))}

            {item.kind === "kanji" && (
              <div className="mt-4 text-center">
                <a href={href("write", item.id)} className="text-small font-bold text-ai-600 underline underline-offset-4">
                  {t.practiceKanji}
                </a>
              </div>
            )}

            {mode === "binary" ? (
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  onClick={() => grade(binaryToGrade("unknown"))}
                  className="rounded-xl border-2 border-shu-100 bg-shu-50 px-3 py-4 text-center transition hover:-translate-y-0.5 hover:border-shu-400"
                >
                  <span className="block text-body-sm font-extrabold text-shu-700">{t.gradeUnknown}</span>
                  <span className="mt-0.5 block font-mono text-caption text-sumi-500">{previews[0]?.label}</span>
                  <span className="mt-0.5 block font-mono text-caption text-sumi-500">Z</span>
                </button>
                <button
                  onClick={() => grade(binaryToGrade("know"))}
                  className="rounded-xl border-2 border-matcha-100 bg-matcha-50 px-3 py-4 text-center transition hover:-translate-y-0.5 hover:border-matcha-400"
                >
                  <span className="block text-body-sm font-extrabold text-matcha-600">{t.gradeKnow}</span>
                  <span className="mt-0.5 block font-mono text-caption text-sumi-500">{previews[2]?.label}</span>
                  <span className="mt-0.5 block font-mono text-caption text-sumi-500">X</span>
                </button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-4 gap-2">
                {GRADES.map((g, i) => (
                  <button
                    key={g.g}
                    onClick={() => grade(g.g)}
                    className={cn(
                      "rounded-xl border-2 px-2 py-3 text-center transition hover:-translate-y-0.5",
                      g.tone === "shu" ? "border-shu-100 bg-shu-50 hover:border-shu-400"
                        : g.tone === "kin" ? "border-kin-100 bg-kin-50 hover:border-kin-400"
                          : g.tone === "matcha" ? "border-matcha-100 bg-matcha-50 hover:border-matcha-400"
                            : "border-ai-100 bg-ai-50 hover:border-ai-400",
                    )}
                  >
                    <span className={cn("block text-body-sm font-extrabold",
                      g.tone === "shu" ? "text-shu-700" : g.tone === "kin" ? "text-kin-600" : g.tone === "matcha" ? "text-matcha-600" : "text-ai-600")}>
                      {language === "en" ? g.en : g.mn}
                    </span>
                    <span className="mt-0.5 block font-mono text-caption text-sumi-500">{previews[i]?.label}</span>
                    <span className="mt-0.5 block font-mono text-caption text-sumi-500">{i + 1}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-caption text-sumi-600">
        {mode === "binary" ? (
          <>
            <Kbd>Space</Kbd> {t.kbReveal} · <Kbd>Z</Kbd>/<Kbd>X</Kbd> {t.kbBinary} · <Kbd>H</Kbd> {t.kbHint} · <Kbd>R</Kbd> {t.kbReplay} · <Kbd>Esc</Kbd> {t.kbExit}
          </>
        ) : (
          <>
            <Kbd>Space</Kbd> {t.kbReveal} · <Kbd>1–4</Kbd> {t.kbRate} · <Kbd>H</Kbd> {t.kbHint} · <Kbd>R</Kbd> {t.kbReplay} · <Kbd>Esc</Kbd> {t.kbExit}
          </>
        )}
      </p>
    </div>
  );
}

/** Input, textarea, select, contenteditable дотор товчлуурын shortcut ажиллахгүй. */
function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

const frontIsJapanese = (d: Direction) => d === "jp-mn" || d === "listen";

/** Гарын товчлолын тэмдэг — «товчлуур» хэлбэртэй, цайвар дэвсгэр дээр тод. */
function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-sumi-900/20 bg-white px-1 py-px font-mono text-caption font-bold text-sumi-700">
      {children}
    </kbd>
  );
}
const flip = (it: SessionItem, d: Direction): Partial<SessionItem> => {
  if (d === "mn-jp") return { front: it.back[0], back: [it.front], reading: it.reading };
  return {};
};

/* ─────────────── Хөрвүүлэлт ─────────────── */
export function vocabToItem(v: Vocab, _d: Direction, language: Language = "mn"): SessionItem {
  return {
    id: v.id,
    kind: "vocab",
    level: v.lvl,
    front: v.w,
    reading: v.r,
    back: language === "en"
      ? (v.en.length ? v.en : v.mn ?? [MN_PENDING])
      : (v.mn?.length ? v.mn : [MN_PENDING]),
    extra: language === "en" ? undefined : v.en.join("; "),
    audio: v.w,
    examples: v.ex.map((e) => ({ ja: e.ja, fg: e.fg, mn: e.mn ?? undefined, en: e.en })),
    word: v,
  };
}

/** Дүрмийн SRS карт — `g:<id>` түлхүүрээр (үг/ханзтай мөргөлдөхгүй). */
export function grammarToItem(g: Grammar, _d: Direction, language: Language = "mn"): SessionItem {
  const en = Array.isArray(g.en) ? g.en.join("; ") : g.en;
  return {
    id: `g:${g.id}`,
    kind: "grammar",
    level: g.lvl,
    front: g.p,
    reading: "",
    back: language === "en" ? [en || MN_PENDING] : [g.mn ?? en ?? MN_PENDING],
    extra: g.note ?? g.form ?? undefined,
    examples: (g.ex ?? [])
      .filter((e): e is typeof e & { ja: string } => typeof e.ja === "string")
      .slice(0, 2)
      .map((e) => ({ ja: e.ja, fg: e.fg, mn: e.mn ?? undefined, en: e.en })),
  };
}

export function kanjiToItem(k: Kanji, _d: Direction, language: Language = "mn"): SessionItem {
  const back = language === "en"
    ? (k.en.length ? k.en : k.mn)
    : (k.mn.length ? k.mn : (k.en.length ? k.en : [MN_PENDING]));
  return {
    id: k.k,
    kind: "kanji",
    level: k.lvl,
    front: k.k,
    reading: [...k.on.slice(0, 2), ...k.kun.slice(0, 2)].join("・"),
    back,
    extra: language === "en"
      ? `${k.s ?? "?"} ${"strokes"}${k.en.length ? ` · ${k.en.join(", ")}` : ""}`
      : `${k.s ?? "?"} зурлага${k.mn.length ? ` · ${k.en.join(", ")}` : ""}`,
    audio: k.k,
    word: k,
  };
}

/* ─────────────── Тойм самбар ─────────────── */
export function MemoryPanel() {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const mem = useMemo(() => memoryStats(doc.srs), [doc.srs]);
  return (
    <Card>
      <SectionTitle jp="記憶" title={t.memoryTitle} />
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { l: t.totalReviewsRow, v: mem.reviews.toLocaleString(), s: t.lapsesSub(mem.lapses) },
          { l: t.accuracyRow, v: `${Math.round(mem.accuracy * 100)}%`, s: t.accSub },
          { l: t.retentionRow, v: `${Math.round(mem.retention * 100)}%`, s: t.retSub },
          { l: t.forgettingRow, v: `${Math.round(mem.forgettingRate * 100)}%`, s: t.fSub },
        ].map((x) => (
          <div key={x.l} className="card-flat px-4 py-3.5">
            <p className="text-caption font-bold uppercase tracking-wide text-sumi-400">{x.l}</p>
            <p className="mt-1 font-mono text-heading font-extrabold tabnum leading-none">{x.v}</p>
            <p className="mt-1 text-caption text-sumi-500">{x.s}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-xl bg-sumi-900/4 px-3.5 py-3 text-small leading-relaxed text-sumi-600">
        {t.mistakesNote(mistakeCounts(doc.mistakes).records, mistakeCounts(doc.mistakes).remaining)}
      </p>
    </Card>
  );
}
