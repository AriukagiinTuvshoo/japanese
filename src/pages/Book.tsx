/**
 * Ном — сонгосон түвшний ханз, үг, дүрмийг нэг хэвлэгдэх ном болгоно.
 * PDF нь хөтчийн «Хэвлэх → Save as PDF»-ээр үүснэ: шинэ dependency, сервергүй.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "../utils/cn";
import { loadAllGrammar, loadAllKanji, loadAllVocab, loadStrokes } from "../lib/data";
import { LEVELS, type Grammar, type Kanji, type Level, type StrokeMap, type Vocab } from "../lib/types";
import { ui } from "../lib/i18n";
import { grammarLabel, stripFurigana } from "../lib/text";
import { structureLabel } from "../lib/grammar-structure";
import { useStore } from "../lib/store";
import { Button, Chip, Furigana, LevelBadge } from "../components/ui";

type SectionId = "kanji" | "vocab" | "grammar";
interface BookData { kanji: Kanji[]; vocab: Vocab[]; grammar: Grammar[] }

/** Бичих дараалал — KanjiVG замаас үе шаттай жижиг ханз (хэвлэхэд хэвээр). */
function StrokeStrip({ paths }: { paths: string[] }) {
  return (
    <div className="book-strokes flex flex-wrap gap-1">
      {paths.map((_, i) => (
        <svg key={i} viewBox="0 0 109 109" className="book-stroke" aria-hidden>
          {paths.slice(0, i + 1).map((d, j) => (
            <path key={j} d={d} fill="currentColor" />
          ))}
        </svg>
      ))}
    </div>
  );
}

export default function Book() {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const startLevel: Level = doc.profile.current === "zero" ? doc.profile.target : doc.profile.current;

  const [levels, setLevels] = useState<Level[]>([startLevel]);
  const [sections, setSections] = useState<Record<SectionId, boolean>>({ kanji: true, vocab: true, grammar: true });
  const [opts, setOpts] = useState({ readings: true, meanings: true, words: false, examples: false, noteLines: false, strokes: false, blanks: false });
  const [editing, setEditing] = useState<string | null>(null);
  const [volume, setVolume] = useState(1);
  const [srsOnly, setSrsOnly] = useState(false);
  const [draftNote, setDraftNote] = useState("");
  const [data, setData] = useState<BookData | null>(null);
  const [strokes, setStrokes] = useState<StrokeMap | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { setVolume(1); }, [data]);
  const [estPages, setEstPages] = useState(0);
  const sheetRef = useRef<HTMLElement | null>(null);

  const activeSections = (Object.keys(sections) as SectionId[]).filter((s) => sections[s]);
  const canBuild = levels.length > 0 && activeSections.length > 0 && !busy;

  const rows = data
    ? (sections.kanji ? data.kanji.length : 0) + (sections.vocab ? data.vocab.length : 0) + (sections.grammar ? data.grammar.length : 0)
    : 0;
  const VOLUME_SIZE = 500;
  const volumeCount = rows > 0 ? Math.ceil(rows / VOLUME_SIZE) : 0;

  /** Сонгосон ботийн мөрүүд (том номыг хэсэглэж хэвлэх). */
  const viewData = useMemo<BookData | null>(() => {
    if (!data) return null;
    if (rows <= VOLUME_SIZE) return data;
    const start = (volume - 1) * VOLUME_SIZE;
    const end = volume * VOLUME_SIZE;
    let offset = 0;
    const slice = (arr: any[]) => {
      const s = Math.max(0, start - offset);
      const e = Math.max(0, end - offset);
      offset += arr.length;
      return arr.slice(s, e);
    };
    return {
      kanji: sections.kanji ? slice(data.kanji) : [],
      vocab: sections.vocab ? slice(data.vocab) : [],
      grammar: sections.grammar ? slice(data.grammar) : [],
    };
  }, [data, volume, sections, rows]);
  const viewRows = viewData
    ? (sections.kanji ? viewData.kanji.length : 0) + (sections.vocab ? viewData.vocab.length : 0) + (sections.grammar ? viewData.grammar.length : 0)
    : 0;

  /** Харагдаж буй мөрүүдийн түлхүүр — тэмдэглэл/суралцсан нь эдгээрт хадгалагдана. */
  const rowKeys = useMemo(() => {
    if (!data) return [];
    return [
      ...(sections.kanji ? data.kanji.map((k) => `k:${k.k}`) : []),
      ...(sections.vocab ? data.vocab.map((v) => `v:${v.id}`) : []),
      ...(sections.grammar ? data.grammar.map((g) => `g:${g.id}`) : []),
    ];
  }, [data, sections]);

  const doneCount = rowKeys.filter((k) => doc.bookDone?.[k]).length;
  const noteCount = rowKeys.filter((k) => doc.bookNotes?.[k]).length;

  /* Хэвлэхээс өмнө хуудасны тооцен — том номын хэвлэлт удаан болохыг урьдчилан хэлнэ. */
  useEffect(() => {
    if (!data) { setEstPages(0); return; }
    const el = sheetRef.current;
    if (!el) return;
    const id = requestAnimationFrame(() => {
      // A4-ийн бичвэрийн өндөр ≈ 1000px (297 − 34mm), хэсгийн хуудас хуваалтыг тооцсон.
      setEstPages(Math.max(1, Math.ceil(el.getBoundingClientRect().height / 1000)));
    });
    return () => cancelAnimationFrame(id);
  }, [data, opts, sections, language]);

  const startNote = (key: string, current: string) => {
    setEditing(key);
    setDraftNote(current);
  };
  const saveNote = (key: string) => {
    actions.setBookNote(key, draftNote);
    setEditing(null);
  };

  /** Ханзны холбоос үгсийн жишээ өгүүлбэр — үгийн сангаас хайна. */
  const exByWord = useMemo(() => {
    const map = new Map<string, { ja?: string; fg?: string; mn?: string | null; en?: string }[]>();
    for (const v of data?.vocab ?? []) {
      if (v.ex?.length) map.set(v.w, v.ex);
    }
    return map;
  }, [data]);

  const mqCounts = useMemo(() => {
    if (!data) return { draft: 0, auto: 0 };
    let draft = 0, auto = 0;
    for (const k of data.kanji) { if (k.mq === "draft") draft++; else if (k.mq === "auto") auto++; }
    for (const v of data.vocab) { if (v.mq === "draft") draft++; else if (v.mq === "auto") auto++; }
    return { draft, auto };
  }, [data]);

  async function build() {
    if (!levels.length || !activeSections.length) return;
    setBusy(true);
    setError(null);
    try {
      const [kanji, vocab, grammar, strokeMaps] = await Promise.all([
        loadAllKanji(),
        loadAllVocab(),
        loadAllGrammar(),
        Promise.all(levels.map((l) => loadStrokes(l))),
      ]);
      const inLevels = <T extends { lvl: Level }>(arr: T[]) => arr.filter((x) => levels.includes(x.lvl));
      let vocabFiltered = inLevels(vocab);
      if (srsOnly) vocabFiltered = vocabFiltered.filter((v) => !!doc.srs[v.id]);
      setData({ kanji: inLevels(kanji), vocab: vocabFiltered, grammar: inLevels(grammar) });
      setStrokes(Object.assign({}, ...strokeMaps));
    } catch (e) {
      setError(e);
      setData(null);
      setStrokes(null);
    } finally {
      setBusy(false);
    }
  }

  async function printBook() {
    const prev = document.title;
    document.title = t.bookPrintTitle;
    document.documentElement.lang = language;
    try {
      // Веб фонт (Noto JP г.м.) ачаалагдсаны дараа хэвлэнэ — PDF-д fallback фонт орохгүй.
      await document.fonts?.ready;
      window.print();
    } finally {
      document.title = prev;
    }
  }

  // Түвшин солиход хуучин номыг харуулахгүй — «Дахин бэлтгэх» шаардана.
  const toggleLevel = (l: Level) => {
    setLevels((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));
    setData(null);
  };

  /** Мөр бүрийн ✓ (суралцсан) / ✎ (тэмдэглэл) — хэвлэхэд нуугдана. */
  const rowTools = (key: string) => {
    const done = Boolean(doc.bookDone?.[key]);
    const hasNote = Boolean(doc.bookNotes?.[key]);
    return (
      <span className="no-print ml-auto flex shrink-0 items-center gap-1 self-center">
        <button
          type="button"
          aria-pressed={done}
          aria-label={t.bookDoneToggle}
          title={t.bookDoneToggle}
          onClick={() => actions.toggleBookDone(key)}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-full border text-caption font-bold transition",
            done ? "border-shu-500 bg-shu-500 text-white" : "border-sumi-900/20 text-sumi-600 hover:border-sumi-900/40",
          )}
        >
          {done ? "✓" : "○"}
        </button>
        <button
          type="button"
          aria-label={hasNote ? t.bookNoteEdit : t.bookNoteAdd}
          title={hasNote ? t.bookNoteEdit : t.bookNoteAdd}
          onClick={() => startNote(key, doc.bookNotes?.[key] ?? "")}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-full border text-caption transition",
            hasNote ? "border-kin-600 bg-kin-50 text-kin-600" : "border-sumi-900/20 text-sumi-600 hover:border-sumi-900/40",
          )}
        >
          ✎
        </button>
      </span>
    );
  };

  /** Тэмдэглэлийн харагдац — засварлаж байгаа үед textarea, бусад үед текст. */
  const rowNote = (key: string) => {
    if (editing === key) {
      return (
        <div className="no-print mt-1 space-y-1.5">
          <textarea
            autoFocus
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveNote(key);
              if (e.key === "Escape") setEditing(null);
            }}
            rows={2}
            placeholder={t.bookNotePlaceholder}
            className="w-full rounded-lg border border-sumi-900/15 bg-white px-2.5 py-1.5 text-small leading-relaxed text-sumi-800 outline-none focus:border-shu-500"
          />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => saveNote(key)} className="rounded-md bg-shu-500 px-2.5 py-1 text-caption font-bold text-white">{t.bookNoteSave}</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-sumi-900/15 px-2.5 py-1 text-caption font-bold text-sumi-600">{t.bookNoteCancel}</button>
            {doc.bookNotes?.[key] && (
              <button
                type="button"
                onClick={() => { actions.setBookNote(key, ""); setEditing(null); }}
                className="rounded-md border border-shu-500/30 px-2.5 py-1 text-caption font-bold text-shu-600"
              >
                {t.bookNoteDelete}
              </button>
            )}
          </div>
        </div>
      );
    }
    const note = doc.bookNotes?.[key];
    return (
      <>
        {note && <p className="book-note mt-1 whitespace-pre-wrap rounded-r-md border-l-2 border-kin-600 bg-kin-50 px-2.5 py-1 text-caption leading-relaxed text-sumi-700">{note}</p>}
        {opts.noteLines && <div className="book-note-line" aria-hidden />}
      </>
    );
  };

  /** Жишээ өгүүлбэр — фуриганатай (fg), хэвлэхэд хуваагдахгүй. */
  const renderExamples = (list: { ja?: string; fg?: string; mn?: string | null; en?: string }[] | undefined, max: number) => {
    // Олон үгийн жишээнээс ижил өгүүлбэр давхар орж болно — эх бичвэрээр нь шүүнэ.
    const seen = new Set<string>();
    const items = (list ?? [])
      .filter((e) => {
        if (!e.ja || !(e.mn || e.en)) return false;
        const key = (e.fg || e.ja).replace(/[\s{}\|]/g, "");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, max);
    const showMn = !opts.blanks;
    if (!items.length) return null;
    return (
      <ul className="book-ex mt-1 space-y-0.5">
        {items.map((ex, i) => {
          const text = ex.fg || ex.ja || "";
          return (
            <li key={i} className="text-caption leading-relaxed text-sumi-600">
              <span className="font-jp">{opts.readings && ex.fg ? <Furigana text={text} /> : stripFurigana(text)}</span>
              {showMn && <span className="book-ex-mn"> — {language === "en" ? (ex.en ?? ex.mn) : (ex.mn ?? ex.en)}</span>}
            </li>
          );
        })}
      </ul>
    );
  };

  const Toggle = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-caption font-bold transition",
        on ? "border-shu-500 bg-shu-500 text-white" : "border-sumi-900/15 bg-white/70 text-sumi-600 hover:border-sumi-900/30",
      )}
    >
      <span aria-hidden className={cn("font-mono", on ? "text-white" : "text-sumi-600")}>{on ? "✓" : "＋"}</span>
      {children}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="no-print">
        <p className="font-jp text-caption font-medium tracking-[0.3em] text-shu-500">{t.bookKicker}</p>
        <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight text-sumi-900">{t.bookTitle}</h1>
        <p className="mt-2 max-w-2xl text-small leading-relaxed text-sumi-600">{t.bookSub}</p>
      </div>

      <div className="no-print card space-y-5 p-5">
        <div>
          <p className="text-caption font-bold uppercase tracking-wider text-sumi-600">{t.bookLevels}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {LEVELS.map((l) => <Toggle key={l} on={levels.includes(l)} onClick={() => toggleLevel(l)}>{l}</Toggle>)}
          </div>
        </div>

        <div>
          <p className="text-caption font-bold uppercase tracking-wider text-sumi-600">{t.bookSections}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Toggle on={sections.kanji} onClick={() => setSections((s) => ({ ...s, kanji: !s.kanji }))}>{t.bookKanji}</Toggle>
            <Toggle on={sections.vocab} onClick={() => setSections((s) => ({ ...s, vocab: !s.vocab }))}>{t.bookVocab}</Toggle>
            <Toggle on={sections.grammar} onClick={() => setSections((s) => ({ ...s, grammar: !s.grammar }))}>{t.bookGrammar}</Toggle>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setSections({ kanji: true, vocab: true, grammar: true })} className="rounded-lg bg-sumi-900/5 px-2.5 py-1.5 text-caption font-bold text-sumi-600 hover:text-sumi-900">{t.bookPresetAll}</button>
            <button type="button" onClick={() => setSections({ kanji: true, vocab: false, grammar: false })} className="rounded-lg bg-sumi-900/5 px-2.5 py-1.5 text-caption font-bold text-sumi-600 hover:text-sumi-900">{t.bookKanji}</button>
            <button type="button" onClick={() => setSections({ kanji: false, vocab: true, grammar: false })} className="rounded-lg bg-sumi-900/5 px-2.5 py-1.5 text-caption font-bold text-sumi-600 hover:text-sumi-900">{t.bookVocab}</button>
            <button type="button" onClick={() => setSections({ kanji: false, vocab: false, grammar: true })} className="rounded-lg bg-sumi-900/5 px-2.5 py-1.5 text-caption font-bold text-sumi-600 hover:text-sumi-900">{t.bookGrammar}</button>
            <Toggle on={srsOnly} onClick={() => setSrsOnly((v) => !v)}>{t.bookSrsOnly}</Toggle>
          </div>
        </div>

        <div>
          <p className="text-caption font-bold uppercase tracking-wider text-sumi-600">{t.bookOptions}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Toggle on={opts.readings} onClick={() => setOpts((o) => ({ ...o, readings: !o.readings }))}>{t.bookOptReadings}</Toggle>
            <Toggle on={opts.meanings} onClick={() => setOpts((o) => ({ ...o, meanings: !o.meanings }))}>{t.bookOptMeanings}</Toggle>
            <Toggle on={opts.words} onClick={() => setOpts((o) => ({ ...o, words: !o.words }))}>{t.bookOptWords}</Toggle>
            <Toggle on={opts.examples} onClick={() => setOpts((o) => ({ ...o, examples: !o.examples }))}>{t.bookOptExamples}</Toggle>
            <Toggle on={opts.strokes} onClick={() => setOpts((o) => ({ ...o, strokes: !o.strokes }))}>{t.bookOptStrokes}</Toggle>
            <Toggle on={opts.blanks} onClick={() => setOpts((o) => ({ ...o, blanks: !o.blanks }))}>{t.bookOptBlank}</Toggle>
            <Toggle on={opts.noteLines} onClick={() => setOpts((o) => ({ ...o, noteLines: !o.noteLines }))}>{t.bookNoteLines}</Toggle>
          </div>
          <p className="mt-2 text-caption leading-relaxed text-sumi-600">{t.bookNoteHint}</p>
        </div>

        {data && rows > VOLUME_SIZE && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-caption font-bold text-sumi-600">{t.bookVolume}:</span>
            {Array.from({ length: volumeCount }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setVolume(i + 1)}
                className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition",
                  volume === i + 1 ? "bg-sumi-900 text-white" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}
              >
                {t.bookVolumeN(i + 1, i * VOLUME_SIZE + 1, Math.min((i + 1) * VOLUME_SIZE, rows))}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-sumi-900/8 pt-4">
          <Button onClick={build} disabled={!canBuild}>{data ? t.bookBuildAgain : t.bookBuild}</Button>
          <Button variant="outline" onClick={printBook} disabled={!viewData || viewRows === 0 || !levels.length || !activeSections.length}>{t.bookPrint}</Button>
          {data && <span className="text-caption font-semibold tabnum text-sumi-600">{t.bookPages(estPages)}</span>}
          {busy && <span className="text-small font-bold text-sumi-600">{t.bookPreparing}</span>}
          {data && <Chip tone={rows > 4000 ? "kin" : "matcha"}>{t.bookRows(rows)}</Chip>}
          {data && <span className="text-caption font-semibold text-sumi-600">{t.bookProgress(doneCount, rowKeys.length, noteCount)}</span>}
          <span className="text-caption text-sumi-600">{t.bookPrintHint}</span>
        </div>
        {!levels.length && <p className="text-small font-bold text-shu-600">{t.bookEmpty}</p>}
        {data && (rows > VOLUME_SIZE || estPages > 250) && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-small font-bold text-amber-800">
            {rows > VOLUME_SIZE ? t.bookTooBig : t.bookPagesWarn}
          </div>
        )}
        {error != null && <p className="text-small font-bold text-shu-600">{String((error as Error)?.message ?? error)}</p>}
      </div>

      {data && rows > 0 && (
        <article ref={sheetRef} lang={language} className="book-root card mx-auto max-w-5xl p-6 sm:p-10">
          <header className="book-cover">
            <div className="relative">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="book-kicker">Nihongo Dōjō · {t.appSubtitle}</p>
                  <h1 className="book-title mt-3 font-mincho">{t.bookCoverTitle}</h1>
                  <p className="mt-2 text-small font-semibold tracking-[0.14em] text-sumi-600">{levels.join(" · ")} · {t.bookKanji} · {t.bookVocab} · {t.bookGrammar}</p>
                </div>
                <span className="book-seal font-mincho" aria-hidden>道</span>
              </div>

              <div className="book-cover-rule mt-8" aria-hidden />

              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                <div>
                  <dt className="book-meta-label">{t.bookLevels}</dt>
                  <dd className="book-meta-value tabnum">{levels.join(" · ")}</dd>
                </div>
                <div>
                  <dt className="book-meta-label">{t.bookCoverRows}</dt>
                  <dd className="book-meta-value tabnum">{viewRows.toLocaleString(language === "en" ? "en-US" : "mn-MN")}</dd>
                </div>
                <div>
                  <dt className="book-meta-label">{t.bookToc}</dt>
                  <dd className="book-meta-value">{activeSections.length} / 3</dd>
                </div>
                <div>
                  <dt className="book-meta-label">{t.bookGenerated}</dt>
                  <dd className="book-meta-value tabnum">{new Date().toISOString().slice(0, 10)}</dd>
                </div>
              </dl>

              <p className="mt-8 max-w-xl text-caption leading-relaxed text-sumi-600">{t.bookProvenance}</p>
              {mqCounts.draft + mqCounts.auto > 0 && (
                <p className="mt-1 text-caption text-sumi-600">{t.bookMqNote(mqCounts.draft, mqCounts.auto)}</p>
              )}
            </div>
          </header>

          <section className="book-toc py-8">
            <h2 className="book-kicker">{t.bookToc}</h2>
            <ul className="mt-4 space-y-3 text-body text-sumi-800">
              {sections.kanji && <li className="book-toc-row"><span className="book-toc-num tabnum">01</span><span className="font-bold">{t.bookKanji}</span><span className="book-leader" aria-hidden /><span className="tabnum font-semibold text-sumi-600">{viewData?.kanji.length ?? 0}</span></li>}
              {sections.vocab && <li className="book-toc-row"><span className="book-toc-num tabnum">02</span><span className="font-bold">{t.bookVocab}</span><span className="book-leader" aria-hidden /><span className="tabnum font-semibold text-sumi-600">{viewData?.vocab.length ?? 0}</span></li>}
              {sections.grammar && <li className="book-toc-row"><span className="book-toc-num tabnum">03</span><span className="font-bold">{t.bookGrammar}</span><span className="book-leader" aria-hidden /><span className="tabnum font-semibold text-sumi-600">{viewData?.grammar.length ?? 0}</span></li>}
            </ul>
            <div className="book-howto mt-8 border-t border-sumi-900/10 pt-4">
              <p className="book-kicker">{t.bookHowTo}</p>
              <ol className="mt-2 space-y-1 text-small leading-relaxed text-sumi-600">
                <li>1. {t.bookHowTo1}</li>
                <li>2. {t.bookHowTo2}</li>
                <li>3. {t.bookHowTo3}</li>
              </ol>
            </div>
          </section>

          {sections.kanji && (viewData?.kanji.length ?? 0) > 0 && (
            <section className="book-section">
              <header className="book-section-head">
                <span className="book-section-num tabnum">01</span>
                <div>
                  <h2 className="book-section-title">{t.bookKanji}</h2>
                  <p className="book-section-sub">{viewData?.kanji.length ?? 0} · {levels.join(" · ")}</p>
                </div>
                <span className="book-section-mark font-mincho" aria-hidden>漢</span>
              </header>
              <div className="mt-5 space-y-6">
                {(viewData?.kanji ?? []).map((k) => (
                  <div key={k.k} className="book-row border-b border-sumi-900/10 pb-4">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-mincho text-display font-bold leading-none text-sumi-900">{k.k}</span>
                      <LevelBadge level={k.lvl} size="sm" />
                      {opts.readings && (
                        <span className="text-small font-semibold text-sumi-600">
                          {k.on.length ? `${t.onShort} ${k.on.join("・")}` : ""}{k.on.length && k.kun.length ? " · " : ""}{k.kun.length ? `${t.kunShort} ${k.kun.join("・")}` : ""}
                        </span>
                      )}
                      {rowTools(`k:${k.k}`)}
                    </div>
                    {opts.meanings && (opts.blanks
                      ? <div className="book-blank" aria-hidden />
                      : <p className="mt-1 text-body font-semibold text-sumi-800">{language === "en" ? k.en.join("; ") : k.mn.join("; ")}</p>)}
                    {opts.strokes && strokes?.[k.k]?.length ? <StrokeStrip paths={strokes[k.k]} /> : null}
                    {opts.words && k.w.length > 0 && (
                      <p className="mt-1 text-small text-sumi-600">
                        {k.w.slice(0, 8).map((w) => `${w.w}（${w.r}）${language === "en" ? (w.en || w.mn) : w.mn}`).join(" · ")}
                      </p>
                    )}
                    {opts.examples && renderExamples(
                      (() => {
                        const lists = k.w.map((w) => exByWord.get(w.w) ?? []).filter((l) => l.length > 0);
                        const out: { ja?: string; fg?: string; mn?: string | null; en?: string }[] = [];
                        for (let i = 0; i < 2; i++) for (const l of lists) if (l[i]) out.push(l[i]);
                        return out;
                      })(),
                      2,
                    )}
                    {rowNote(`k:${k.k}`)}
                  </div>
                ))}
              </div>
            </section>
          )}

          {sections.vocab && (viewData?.vocab.length ?? 0) > 0 && (
            <section className="book-section">
              <header className="book-section-head">
                <span className="book-section-num tabnum">02</span>
                <div>
                  <h2 className="book-section-title">{t.bookVocab}</h2>
                  <p className="book-section-sub">{viewData?.vocab.length ?? 0} · {levels.join(" · ")}</p>
                </div>
                <span className="book-section-mark font-mincho" aria-hidden>単</span>
              </header>
              <div className="mt-5 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
                {(viewData?.vocab ?? []).map((v) => (
                  <div key={v.id} className="book-row border-b border-sumi-900/6 pb-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="font-jp text-body font-bold text-sumi-900">{v.w}</span>
                      {opts.readings && v.r !== v.w && <span className="font-jp text-caption text-sumi-600">{v.r}</span>}
                      {opts.meanings && (
                        opts.blanks ? (
                          <span className="book-blank book-blank-inline" aria-hidden />
                        ) : (
                          <>
                            <span className="book-leader hidden sm:block" aria-hidden />
                            <span className="text-right text-small text-sumi-700">
                              {language === "en" ? v.en.join("; ") : (v.mn ?? []).join(", ")}
                            </span>
                          </>
                        )
                      )}
                      {rowTools(`v:${v.id}`)}
                    </div>
                    {opts.examples && renderExamples(v.ex, 2)}
                    {rowNote(`v:${v.id}`)}
                  </div>
                ))}
              </div>
            </section>
          )}

          {sections.grammar && (viewData?.grammar.length ?? 0) > 0 && (
            <section className="book-section">
              <header className="book-section-head">
                <span className="book-section-num tabnum">03</span>
                <div>
                  <h2 className="book-section-title">{t.bookGrammar}</h2>
                  <p className="book-section-sub">{viewData?.grammar.length ?? 0} · {levels.join(" · ")}</p>
                </div>
                <span className="book-section-mark font-mincho" aria-hidden>文</span>
              </header>
              <div className="mt-5 space-y-6">
                {(viewData?.grammar ?? []).map((g) => (
                  <div key={g.id} className="book-row border-b border-sumi-900/10 pb-4">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-jp text-subhead font-extrabold text-sumi-900">{grammarLabel(g.p, language)}</span>
                      <LevelBadge level={g.lvl} size="sm" />
                      {rowTools(`g:${g.id}`)}
                    </div>
                    {opts.meanings && (opts.blanks
                      ? <div className="book-blank" aria-hidden />
                      : <p className="mt-1 text-body font-semibold leading-relaxed text-sumi-800">{language === "en" ? String(Array.isArray(g.en) ? g.en.join("; ") : g.en) : g.mn}</p>)}
                    {g.form && <p className="mt-1 text-small text-sumi-600">{structureLabel(g.form, language)}</p>}
                    {opts.examples && renderExamples(g.ex, 4)}
                    {rowNote(`g:${g.id}`)}
                  </div>
                ))}
              </div>
            </section>
          )}

          <footer className="mt-8 border-t border-sumi-900/10 pt-3 text-caption text-sumi-600">{t.bookSource}</footer>
        </article>
      )}
    </div>
  );
}
