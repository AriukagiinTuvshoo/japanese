/**
 * Өдрийн хичээл — идэвхтэй төлөвлөгөөнөөс өдөр бүрийн материал үүсгэж,
 * дэлгэцээр үзэх ба A4 цаасан дээр ажиллах PDF болгож хэвлэнэ.
 * Шинэ dependency/сервергүй: хөтчийн «Хэвлэх → Save as PDF».
 */
import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { loadFullData, loadStrokes } from "../lib/data";
import { LEVEL_LABEL } from "../lib/text";
import { grammarLabel, stripFurigana } from "../lib/text";
import { structureLabel } from "../lib/grammar-structure";
import { currentPlanDay } from "../lib/plan";
import {
  COURSE_DEFAULT_DAYS,
  COURSE_MAX_DAYS,
  COURSE_MIN_DAYS,
  buildCourse,
  clampCourseDays,
  courseDate,
  courseDayCounts,
  type CourseDay,
} from "../lib/course";
import { LEVELS, type Grammar, type Kanji, type Level, type StrokeMap, type Vocab } from "../lib/types";
import { ui } from "../lib/i18n";
import { Button, Card, Chip, Furigana, LevelBadge, PageHeader, SectionTitle, Select, Spinner } from "../components/ui";

interface CourseData {
  kanji: Kanji[];
  vocab: Vocab[];
  grammar: Grammar[];
  strokes: StrokeMap;
}

/** Бичих дараалал — KanjiVG замаас үе шаттай жижиг ханз. */
function StrokeStrip({ paths }: { paths: string[] }) {
  return (
    <div className="course-strokes">
      {paths.map((_, i) => (
        <svg key={i} viewBox="0 0 109 109" className="course-stroke" aria-hidden>
          {paths.slice(0, i + 1).map((d, j) => (
            <path key={j} d={d} fill="currentColor" />
          ))}
        </svg>
      ))}
    </div>
  );
}

type T = (typeof ui)[keyof typeof ui];

function Sheet({ day, level, total, strokes, t, language }: {
  day: CourseDay; level: Level; total: number; strokes: StrokeMap; t: T; language: "mn" | "en";
}) {
  const counts = courseDayCounts(day);
  const meaning = (v: Vocab) => (language === "en" ? v.en.join("; ") : (v.mn ?? v.en).join(", "));
  const kanjiMeaning = (k: Kanji) => (language === "en" ? k.en.join("; ") : k.mn.join("; "));
  const grammarMeaning = (g: Grammar) =>
    language === "en" ? String(Array.isArray(g.en) ? g.en.join("; ") : g.en) : (g.mn ?? g.en);

  return (
    <article className="course-sheet" aria-label={t.courseSheetTitle}>
      <header className="course-sheet-head">
        <p className="course-kicker">Nihongo Dōjō · {t.appSubtitle}</p>
        <div className="course-sheet-top">
          <div>
            <h2 className="course-sheet-title">{t.courseSheetTitle}</h2>
            <p className="course-sheet-meta">
              {level} · {t.courseDayChip(day.day, total)} · {day.date}
            </p>
          </div>
          <span className="course-sheet-seal" aria-hidden>{level}</span>
        </div>
        <p className="course-sheet-name">
          <span>{t.courseName}</span>
          <span className="course-line" aria-hidden />
        </p>
        <p className="course-sheet-goal">
          {t.courseGoal}: {t.courseCounts(counts.kanji, counts.vocab, counts.grammar)}
        </p>
      </header>

      {day.kanji.length > 0 && (
        <section className="course-sec">
          <h3 className="course-sec-title">
            <span className="course-sec-num">01</span>{t.courseSecKanji}
            <span className="course-sec-count">{day.kanji.length}</span>
          </h3>
          <div className="course-kanji-list">
            {day.kanji.map((k) => (
              <div key={k.k} className="course-kanji">
                <div className="course-kanji-head">
                  <span className="course-kanji-char font-mincho">{k.k}</span>
                  <div className="course-kanji-info">
                    {k.on.length > 0 && <p className="course-reading">{t.onShort} {k.on.join("・")}</p>}
                    {k.kun.length > 0 && <p className="course-reading">{t.kunShort} {k.kun.join("・")}</p>}
                    <p className="course-mean">{kanjiMeaning(k)}</p>
                  </div>
                </div>
                {strokes[k.k]?.length ? <StrokeStrip paths={strokes[k.k]} /> : null}
                <div className="course-boxes" aria-hidden>
                  {[0, 1, 2, 3].map((i) => <span key={i} className="course-box" />)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {day.vocab.length > 0 && (
        <section className="course-sec">
          <h3 className="course-sec-title">
            <span className="course-sec-num">02</span>{t.courseSecVocab}
            <span className="course-sec-count">{day.vocab.length}</span>
          </h3>
          <div className="course-vocab">
            {day.vocab.map((v) => (
              <div key={v.id} className="course-vocab-row">
                <span className="course-word font-jp">{v.w}</span>
                <span className="course-word-reading font-jp">{v.r !== v.w ? v.r : ""}</span>
                <span className="course-word-mean">{meaning(v)}</span>
                <span className="course-line course-line-inline" aria-hidden />
              </div>
            ))}
          </div>
        </section>
      )}

      {day.grammar.length > 0 && (
        <section className="course-sec">
          <h3 className="course-sec-title">
            <span className="course-sec-num">03</span>{t.courseSecGrammar}
            <span className="course-sec-count">{day.grammar.length}</span>
          </h3>
          {day.grammar.map((g) => (
            <div key={g.id} className="course-grammar">
              <p className="course-grammar-p font-jp">{grammarLabel(g.p, language)}</p>
              <p className="course-mean">{grammarMeaning(g)}</p>
              {g.form && <p className="course-grammar-form">{structureLabel(g.form, language)}</p>}
              {g.ex.length > 0 && (
                <ul className="course-ex">
                  {g.ex.filter((e) => e.ja).slice(0, 2).map((ex, i) => (
                    <li key={i}>
                      <span className="font-jp">
                        {ex.fg ? <Furigana text={ex.fg} /> : stripFurigana(ex.ja ?? "")}
                      </span>
                      {ex.mn && <span className="course-ex-mn"> — {ex.mn}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {(day.reviewVocab.length > 0 || day.reviewKanji.length > 0) && (
        <section className="course-sec">
          <h3 className="course-sec-title">
            <span className="course-sec-num">04</span>{t.courseSecReview}
            <span className="course-sec-count">{counts.review}</span>
          </h3>
          <div className="course-review">
            {day.reviewKanji.map((k) => (
              <span key={`k-${k.k}`} className="course-review-item">
                <b className="font-mincho">{k.k}</b> {kanjiMeaning(k)}
              </span>
            ))}
            {day.reviewVocab.map((v) => (
              <span key={`v-${v.id}`} className="course-review-item">
                <b className="font-jp">{v.w}</b>（{v.r}）{meaning(v)}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="course-sec course-check">
        <h3 className="course-sec-title">
          <span className="course-sec-num">05</span>{t.courseSecCheck}
        </h3>
        <ol className="course-checklist">
          <li>{t.courseCheck1}</li>
          <li>{t.courseCheck2}</li>
          <li>{t.courseCheck3}</li>
          <li>{t.courseCheck4}</li>
        </ol>
        <div className="course-score">
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className="course-score-line" aria-hidden>
              <span className="course-score-num">{n}</span>
              <span className="course-line" />
            </span>
          ))}
          <span className="course-score-total">{t.courseScore}</span>
        </div>
        <p className="course-notes-label">{t.courseNotes}</p>
        <div className="course-notes" aria-hidden>
          <span className="course-line" /><span className="course-line" />
        </div>
      </section>

      <footer className="course-sheet-foot">
        <span>Nihongo Dōjō · {t.appSubtitle} · {level}</span>
        <span>{t.courseSheetFoot}</span>
      </footer>
    </article>
  );
}

export default function Course() {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const cur = doc.curriculum;

  const [pickLevel, setPickLevel] = useState<Level>(doc.profile.current === "zero" ? doc.profile.target : doc.profile.current);
  const [pickDays, setPickDays] = useState(COURSE_DEFAULT_DAYS);
  const [data, setData] = useState<CourseData | null>(null);
  const [error, setError] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [printRange, setPrintRange] = useState<number | null>(null);
  const [showAllDays, setShowAllDays] = useState(false);
  const [toast, setToast] = useState<{ kind: "done" | "undo"; day: number } | null>(null);

  /* Төлөвлөгөө байгаа үед толгойн түвшний сонгогч хичээлийн өдрүүдийг удирдана. */
  const baseLevel: Level = doc.profile.current === "zero" ? doc.profile.target : doc.profile.current;
  const level: Level = cur ? baseLevel : pickLevel;

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(false);
    Promise.all([loadFullData(), loadStrokes(level)])
      .then(([d, strokes]) => {
        if (!alive) return;
        setData({
          kanji: d.kanjiByLevel[level],
          vocab: d.vocabByLevel[level],
          grammar: d.grammarByLevel[level],
          strokes,
        });
      })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [level]);

  const course = useMemo(() => (data && cur
    ? buildCourse({ days: cur.days, startedAt: cur.startedAt, kanji: data.kanji, vocab: data.vocab, grammar: data.grammar })
    : []), [data, cur]);

  const current = cur ? currentPlanDay(cur.startedAt, cur.days) : 1;
  const day = Math.min(Math.max(1, selectedDay ?? current), cur?.days ?? 1);
  const today = course[day - 1];

  useEffect(() => {
    const done = () => setPrintRange(null);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);

  /* Toast 6 секундын дараа өөрөө арилна. */
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);

  function markDone() {
    if (!today) return;
    const c = courseDayCounts(today);
    actions.completeCurriculumDay(day, { kanji: c.kanji, vocab: c.vocab, grammar: c.grammar, reading: 0, listening: 0 });
    setToast({ kind: "done", day });
  }

  function undoDone(n: number) {
    actions.uncompleteCurriculumDay(n);
    setToast({ kind: "undo", day: n });
  }

  /** Өдөр сонгоод (нарийн дэлгэцэнд) хуудас руу гүйлгэнэ. */
  function openDay(n: number) {
    setSelectedDay(n);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() => document.querySelector(".course-sheet")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  async function printSheets(count: number) {
    setPrintRange(count);
    // Эхлээд хуудсууд render болж, фонт ачаалагдсаны дараа хэвлэнэ.
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    try { await document.fonts?.ready; } catch { /* фонт API байхгүй — хэвлэнэ */ }
    const prev = document.title;
    document.documentElement.lang = language;
    document.title = `Nihongo Dōjō — ${level} · ${t.courseHero}`;
    window.print();
    document.title = prev;
  }

  const sheets = printRange && course.length
    ? course.slice(day - 1, Math.min(course.length, day - 1 + printRange))
    : today ? [today] : [];

  const previewPerDay = data
    ? {
      kanji: Math.ceil(data.kanji.length / Math.max(1, pickDays)),
      vocab: Math.ceil(data.vocab.length / Math.max(1, pickDays)),
      grammar: Math.ceil(data.grammar.length / Math.max(1, pickDays)),
    }
    : null;

  const doneAt = cur?.done?.[day]?.at;
  const doneDays = cur ? Object.keys(cur.done ?? {}).length : 0;
  /* 7 хоногийн зурвас — сүүлээс хэтрэхгүйгээр эхлэлийг тохируулна. */
  const weekStart = Math.min(Math.max(1, day), Math.max(1, (cur?.days ?? 1) - 6));
  const weekDays = course.slice(weekStart - 1, weekStart + 6);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          jp="毎日の稽古"
          title={t.courseHero}
          sub={t.courseHeroSub}
          actions={cur ? (
            <>
              <LevelBadge level={level} />
              {/* Төлөвлөгөө өөр түвшинд байвал түүнийг шошгож харуулна. */}
              {cur.level !== level && (
                <a href={href("plan")} title={t.planLevelChip(cur.level)}>
                  <Chip tone="sumi">{t.planLevelChip(cur.level)}</Chip>
                </a>
              )}
              <Chip tone="sumi">{t.courseDayChip(day, cur.days)}</Chip>
              <Chip tone="matcha">{t.courseDoneDays(doneDays, cur.days)}</Chip>
              {doneAt && <Chip tone="matcha">✓ {t.courseDoneChip}</Chip>}
            </>
          ) : undefined}
        />
      </div>

      {!cur && (
        <Card className="no-print space-y-5">
          <SectionTitle jp="計画を作る" title={t.courseSetupTitle} sub={t.courseSetupSub} />
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-small font-bold text-sumi-700">{t.courseLevel}</p>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {LEVELS.map((l) => (
                  <button key={l} type="button" onClick={() => setPickLevel(l)}
                    className={cn("rounded-xl border py-2.5 text-center transition",
                      pickLevel === l ? "border-shu-500 bg-shu-50 text-shu-700" : "border-sumi-900/10 bg-white/70 text-sumi-700 hover:border-sumi-900/25")}>
                    <span className="block font-mono text-body-sm font-extrabold">{l}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-caption text-sumi-600">{LEVEL_LABEL[language][pickLevel]}</p>
            </div>
            <label className="block">
              <span className="text-small font-bold text-sumi-700">{t.courseDays(pickDays)}</span>
              <input type="range" min={COURSE_MIN_DAYS} max={COURSE_MAX_DAYS} step={1} value={pickDays}
                onChange={(e) => setPickDays(clampCourseDays(Number(e.target.value)))} className="mt-2 w-full" />
              <span className="mt-1 block text-caption text-sumi-600">{t.courseDaysHint}</span>
              <span className="mt-1 block text-caption font-semibold text-sumi-600">
                {t.courseDates(courseDate(Date.now(), 1), courseDate(Date.now(), pickDays))}
              </span>
            </label>
          </div>
          {!data && !error && <Spinner label={t.courseLoading} lang={language} />}
          {error && <p className="text-small font-bold text-shu-600">{t.courseLoadError}</p>}
          {data && previewPerDay && (
            <p className="rounded-xl bg-sumi-900/[0.04] px-4 py-3 text-small text-sumi-600">
              {t.coursePerDay(previewPerDay.kanji, previewPerDay.vocab, previewPerDay.grammar)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="lg" disabled={!data} onClick={() => {
              if (!data) return;
              actions.startCurriculum(pickLevel, pickDays);
              setSelectedDay(1);
            }}>
              {t.courseStartBtn}
            </Button>
            <Button variant="outline" size="lg" onClick={() => navigate("plan")}>{t.plan}</Button>
          </div>
        </Card>
      )}

      {cur && (
        <>
          <Card className="no-print">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{t.courseTodayLesson}</p>
                <p className="mt-1 text-heading font-extrabold text-sumi-900">
                  {t.courseDayChip(day, cur.days)} · <span className="font-mono text-body-sm font-bold text-sumi-600">{course[day - 1]?.date}</span>
                </p>
                {today && <p className="mt-1 text-small text-sumi-600">{t.courseCounts(courseDayCounts(today).kanji, courseDayCounts(today).vocab, courseDayCounts(today).grammar)} · {t.courseReviewN(courseDayCounts(today).review)}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" className="h-11 min-w-11 sm:h-9" disabled={day <= 1} onClick={() => openDay(day - 1)}>{t.coursePrev}</Button>
                <Button size="sm" variant="outline" className="h-11 min-w-11 sm:h-9" disabled={day >= cur.days} onClick={() => openDay(day + 1)}>{t.courseNext}</Button>
                <Select value={String(day)}
                  onChange={(v) => openDay(Number(v))}
                  options={course.map((c) => ({ id: String(c.day), label: `${c.day} · ${c.date}` }))} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Button onClick={() => printSheets(1)} disabled={!today} className="min-h-11 w-full sm:min-h-0 sm:w-auto">{t.coursePrintDay}</Button>
              <Button variant="outline" onClick={() => printSheets(7)} disabled={!today} className="min-h-11 w-full sm:min-h-0 sm:w-auto">{t.coursePrintWeek}</Button>
              {/* Дууссан төлөв нь товч алга болохгүй — эсрэг үйлдэлтэйгээр байнга харагдана. */}
              {doneAt ? (
                <span className="flex min-h-11 items-center gap-2 sm:min-h-0">
                  <Chip tone="matcha">✓ {t.courseDoneChip}</Chip>
                  <Button variant="ghost" size="sm" onClick={() => undoDone(day)}>{t.courseUndo}</Button>
                </span>
              ) : (
                <Button variant="outline" onClick={markDone} className="min-h-11 w-full sm:min-h-0 sm:w-auto">{t.courseMarkDone}</Button>
              )}
              <span className="text-caption text-sumi-600">{t.coursePrintHint}</span>
            </div>
            <p className="mt-2 text-caption text-sumi-600">{t.coursePaperHint}</p>

            {weekDays.length > 0 && (
              <div className="mt-5 border-t border-sumi-900/8 pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{t.courseWeekStrip}</p>
                  <p className="text-caption text-sumi-600">{t.courseWeekStripHint}</p>
                </div>
                <div className="mt-2 flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1">
                  {weekDays.map((d) => {
                    const active = d.day === day;
                    const done = Boolean(cur.done?.[d.day]);
                    const items = d.kanji.length + d.vocab.length + d.grammar.length;
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => openDay(d.day)}
                        aria-current={active ? "true" : undefined}
                        className={cn(
                          "min-w-[4.75rem] shrink-0 snap-start rounded-xl border px-3 py-2 text-left transition",
                          active ? "border-shu-400 bg-shu-50/70 ring-2 ring-shu-500/15" : "border-sumi-900/10 bg-white/70 hover:border-sumi-900/25",
                        )}
                      >
                        <span className="block font-mono text-caption font-bold tabnum text-sumi-600">{d.date.slice(5)}</span>
                        <span className="mt-0.5 flex items-baseline gap-1 text-small font-extrabold text-sumi-800">
                          {d.day}<span className="text-caption font-semibold text-sumi-600">{t.days}</span>{done && <span className="text-matcha-600" aria-label={t.courseDoneChip}>✓</span>}
                        </span>
                        <span className="mt-0.5 block text-caption text-sumi-600">{t.courseItems(items)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Бүтэн календарь — 60/365 хоногийн төлөв нэг харцаар. */}
            <div className="mt-4 border-t border-sumi-900/8 pt-4">
              <button
                type="button"
                aria-expanded={showAllDays}
                onClick={() => setShowAllDays((v) => !v)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sumi-900/10 bg-white/70 px-3 text-small font-bold text-sumi-700 transition hover:border-sumi-900/25 sm:min-h-9"
              >
                {showAllDays ? t.courseAllDaysHide : t.courseAllDays(cur.days)}
                <span aria-hidden className={cn("transition-transform", showAllDays && "rotate-180")}>▾</span>
              </button>
              {showAllDays && (
                <div className="mt-3 grid max-h-56 grid-cols-7 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-10">
                  {course.map((d) => {
                    const active = d.day === day;
                    const done = Boolean(cur.done?.[d.day]);
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => openDay(d.day)}
                        aria-current={active ? "true" : undefined}
                        aria-label={`${d.day} · ${d.date}${done ? " ✓" : ""}`}
                        className={cn(
                          "relative grid h-9 place-items-center rounded-lg border text-caption font-bold tabnum transition",
                          active
                            ? "border-shu-400 bg-shu-50 text-shu-700"
                            : done
                              ? "border-matcha-600/25 bg-matcha-500/10 text-sumi-700"
                              : "border-sumi-900/10 bg-white/60 text-sumi-600 hover:border-sumi-900/25",
                        )}
                      >
                        {d.day}
                        {done && <span aria-hidden className="absolute right-1 top-0.5 text-[10px] leading-none text-matcha-600">✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          {!data && !error && <div className="no-print"><Spinner label={t.courseLoading} lang={language} /></div>}
          {error && <p className="no-print text-small font-bold text-shu-600">{t.courseLoadError}</p>}
          {!today && data && <p className="no-print text-small text-sumi-600">{t.courseEmptyDay}</p>}

          {sheets.map((s) => (
            <Sheet key={s.day} day={s} level={level} total={cur.days} strokes={data?.strokes ?? {}} t={t} language={language} />
          ))}
        </>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-6"
        >
          <div className="flex max-w-md items-center gap-3 rounded-2xl bg-sumi-900 px-4 py-3 text-small font-bold text-washi-50 shadow-float">
            <span>{toast.kind === "done" ? t.courseMarkedDone(toast.day) : t.courseUndone(toast.day)}</span>
            {toast.kind === "done" && (
              <button
                type="button"
                onClick={() => undoDone(toast.day)}
                className="min-h-11 shrink-0 rounded-lg px-2 underline underline-offset-4 hover:text-white"
              >
                {t.courseUndo}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
