import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate } from "../lib/router";
import { useStore } from "../lib/store";
import type { Question } from "../lib/study";
import type { Level } from "../lib/types";
import { quizLogTarget } from "../lib/quizKind";
import { Bar, Button, Chip, Furigana, LevelBadge, Ring } from "./ui";
import { speak } from "./ui";
import { relTime } from "../lib/text";
import { decodeStarOrder, encodeStarOrder, starOrderText } from "../lib/jlpt";
import { sectionOfKind } from "../lib/mistakes";
import { analysisAllowed } from "../lib/examPack";
import { AnalysisPanel } from "./AnalysisPanel";
import { ui } from "../lib/i18n";

/**
 * Алдааны дэвтэрийн түлхүүр — `mistakeId` байвал тэр, эс бөгөөс
 * `refId` → `refKanji` → `id`. Багц асуулт нь өөрийн `mistakeId`-тэй тул
 * нэг үгийн олон асуулт давхцахгүй.
 */
function mistakeKey(q: Question): string {
  return q.mistakeId ?? q.refId ?? q.refKanji ?? q.id;
}

/** Сонголт/од дарааллын хариултыг хүн уншихаар. */
export function answerText(q: Question, code: number | null): string {
  if (q.star) return starOrderText(q.options, code);
  return code !== null ? q.options[code] ?? "—" : "—";
}

export interface QuizResult {
  correct: number;
  total: number;
  minutes: number;
  wrong: Question[];
  /** Хугацаа дууссан тул автоматаар илгээгдсэн эсэх. */
  timedOut?: boolean;
  /** Өгсөн хариултууд — debrief болон шалгалтын түүхэнд. */
  answers?: (number | null)[];
  /** Асуулт тус бүрд зарцуулсан цаг (ms) — pacing телеметр. */
  spentMs?: number[];
  /** «Тэмдэглэсэн» асуултын индексүүд. */
  flagged?: number[];
}

/** Дуудагчийн тохиргоо. */
export interface RunnerOptions {
  /** Шалгалтын горим: таймер, явцын хязгаарлалт. */
  timed?: number;          // минутаар
  /** Асуулт бүрийн дараа тайлбар харуулах эсэх (шалгалтад үгүй). */
  reveal?: boolean;
  /** Асуулт бүрийн дараа автоматаар дараагийнх руу. */
  autoNext?: boolean;
  title?: string;
  sectionLabel?: (q: Question) => string;
  onFinish?: (r: QuizResult) => void;
  /** Дараагийн хэсэг рүү шилжих. */
  nextLabel?: string;
  onNext?: () => void;
  /**
   * Дасгалын түрүүнд бичих төрөл ба түвшин. ӨГӨӨГҮЙ бол quiz түүхэнд
   * бичихгүй — жишиг шалгалт зөвхөн `recordExam`-ээр нэг удаа бүртгэгдэнэ.
   */
  log?: { kind: string; level: Level };
  /** Refresh-ийн дараа сэргээх хариултууд (шалгалт). */
  initialAnswers?: (number | null)[];
  /** Сэргээх асуултын байрлал. */
  initialIndex?: number;
  /** Хариулт эсвэл байрлал өөрчлөгдөх бүрд дуудагдана — шалгалтын зурваст. */
  onProgress?: (p: { index: number; answers: (number | null)[] }) => void;
  /** Шалгалтын горим: асуултын навигатор, 🚩 тэмдэглэх, асуулт тус бүрийн цаг. */
  exam?: boolean;
  /** Дасгалын горимд ч 75 асуултын навигатор харуулна. */
  navigator?: boolean;
  /** Алдааны дэвтэрт бичих эх сурвалж (анхдагч: quiz). */
  mistakeSource?: "quiz" | "exam" | "sprint" | "reading" | "listening";
  /** Пассажтай асуултыг ≥1024px дээр хоёр баганад харуулна. */
  splitView?: boolean;
  /** «🔍 Яагаад гэдгийг харах» — `lock` бол илгээх хүртэл нуугдана. */
  analysis?: "allow" | "lock";
}

export function QuizRunner({
  questions, options = {}, onClose,
}: {
  questions: Question[];
  options?: RunnerOptions;
  onClose?: () => void;
}) {
  const { actions, doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [idx, setIdx] = useState(() => Math.min(Math.max(0, options.initialIndex ?? 0), Math.max(0, questions.length - 1)));
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map((_, i) => options.initialAnswers?.[i] ?? null));
  const [done, setDone] = useState(false);
  const startRef = useRef(Date.now());
  const [left, setLeft] = useState<number | null>(options.timed ? options.timed * 60 : null);
  /** `★` од дарааллын одоогийн байрлал (сонголтын индексээр). */
  const [starPick, setStarPick] = useState<number[]>([]);
  /** «Тэмдэглэсэн» асуултууд — дараа нь эргэж үзэхэд. */
  const [flags, setFlags] = useState<number[]>([]);
  const [nav, setNav] = useState(false);
  /** Навигаторын хэсгийн шүүлтүүр. */
  const [navFilter, setNavFilter] = useState<string>("all");
  /** Багц асуултын дүн шинжилгээ нээлттэй эсэх. */
  const [showAnalysis, setShowAnalysis] = useState(false);
  /** Асуулт тус бүрийн цаг — commitTime() түүнийг хуримтлуулна. */
  const spentRef = useRef<number[]>(questions.map(() => 0));
  const shownAt = useRef(Date.now());
  const wrongRef = useRef<Question[]>([]);
  const answersRef = useRef<(number | null)[]>(answers);
  const finishedRef = useRef(false);
  const progressRef = useRef(options.onProgress);
  progressRef.current = options.onProgress;

  /* Хариулт/байрлал өөрчлөгдөх бүрд эцэг компонентод мэдэгдэнэ (зурвас). */
  useEffect(() => {
    answersRef.current = answers;
    progressRef.current?.({ index: idx, answers });
  }, [answers, idx]);

  const q = questions[idx];
  const total = questions.length;

  /* Одоогийн асуултад зарцуулсан цагийг хуримтлуулна. */
  const commitTime = (at = Date.now()) => {
    spentRef.current[idx] += Math.max(0, at - shownAt.current);
    shownAt.current = at;
  };

  /* ── ★ од дараалал ── */
  const placeStar = (piece: number) => {
    if (done || !q?.star) return;
    if (starPick.includes(piece) || starPick.length >= q.options.length) return;
    const nextOrder = [...starPick, piece];
    setStarPick(nextOrder);
    const code = nextOrder.length === q.options.length ? encodeStarOrder(nextOrder) : null;
    setAnswers((a) => {
      const next = a.slice();
      next[idx] = code;
      return next;
    });
  };

  const removeStar = (slot: number) => {
    if (done || !q?.star) return;
    const nextOrder = starPick.filter((_, k) => k !== slot);
    setStarPick(nextOrder);
    setAnswers((a) => {
      const next = a.slice();
      next[idx] = null;
      return next;
    });
  };

  /* Асуулт солигдоход дүн шинжилгээг хаана. */
  useEffect(() => { setShowAnalysis(false); }, [idx]);

  /* Асуулт солигдоход од дарааллыг хадгалагдсан хариултаас сэргээнэ. */
  useEffect(() => {
    const code = answersRef.current[idx];
    const qq = questions[idx];
    setStarPick(qq?.star && typeof code === "number" ? decodeStarOrder(code, qq.options.length) : []);
  }, [idx, questions]);

  /* ── дуусгах ── */
  const finish = useCallback((finalAnswers: (number | null)[], timedOut = false) => {
    // Нэг л удаа илгээнэ: таймер ба товч зэрэг дуудсан ч давхар бүртгэхгүй.
    if (finishedRef.current) return;
    finishedRef.current = true;
    commitTime();
    const spentMs = spentRef.current.slice();
    const correct = questions.reduce((a, qq, i) => a + (finalAnswers[i] === qq.answer ? 1 : 0), 0);
    const minutes = Math.max(1, Math.round((Date.now() - startRef.current) / 60000));
    const wrong = questions.filter((qq, i) => finalAnswers[i] !== qq.answer);
    wrongRef.current = wrong;

    const target = quizLogTarget(options.log);
    if (target) actions.logQuiz({ ...target, correct, total, minutes });

    // Алдааны дэвтэрт бүртгэх
    /* Од дарааллын асуулт нь толь/ханзны id-гүй тул алдааны дэвтэрт
       бичихгүй — тэдгээр нь зөвхөн шалгалтын debrief-д үлдэнэ. */
    const mistakes = wrong
      .filter((qq) => !qq.star)
      .map((qq) => {
        const i = questions.indexOf(qq);
        return {
          id: mistakeKey(qq),
          kind: qq.kind,
          level: qq.level,
          prompt: qq.prompt,
          answer: qq.options[qq.answer] ?? "",
          given: finalAnswers[i] !== null ? qq.options[finalAnswers[i] as number] ?? "—" : "—",
          note: qq.promptSub,
          section: sectionOfKind(qq.kind),
          source: options.mistakeSource ?? "quiz",
          /* Re-test-д зориулсан snapshot — контент дахин ачаалахгүй. */
          options: qq.options.slice(0, 4),
          answerIndex: qq.answer,
          explain: qq.explain,
        };
      })
      .filter((m) => !!m.id);
    if (mistakes.length) actions.addMistakes(mistakes);
    // Зөв хариулсан алдаануудыг хасах
    questions.forEach((qq, i) => {
      if (finalAnswers[i] === qq.answer) actions.resolveMistake(mistakeKey(qq));
    });

    setDone(true);
    options.onFinish?.({ correct, total, minutes, wrong, timedOut, answers: finalAnswers.slice(), spentMs, flagged: flags.slice() });
  }, [questions, actions, options, total, idx, flags]);

  /* ── таймер ── */
  useEffect(() => {
    if (left === null || done) return;
    // Хугацаа дуусахад хэсгийг АВТОМАТААР илгээнэ — өмнө нь `done` болгоод
    // л гардаг байсан тул хэсгийн үр дүн бүртгэгдэхгүй, шалгалт гацах байв.
    if (left <= 0) { finish(answersRef.current.slice(), true); return; }
    const t = setTimeout(() => setLeft((l) => (l === null ? null : l - 1)), 1000);
    return () => clearTimeout(t);
  }, [left, done, finish]);

  const choose = (i: number) => {
    if (picked !== null || done || q?.star) return;
    setPicked(i);
    setAnswers((a) => {
      const next = a.slice();
      next[idx] = i;
      return next;
    });
    if (options.autoNext) {
      window.setTimeout(() => advance(i), 450);
    }
  };

  const advance = (override?: number) => {
    commitTime();
    const answersNow = answers.slice();
    if (override !== undefined) answersNow[idx] = override;
    if (idx + 1 >= total) {
      finish(answersNow);
    } else {
      setIdx(idx + 1);
      setPicked(null);
    }
  };

  /* Навигатороос асуулт руу шилжих — хариулт хадгалагдана. */
  const goTo = (i: number) => {
    if (done || i === idx) { setNav(false); return; }
    commitTime();
    setIdx(i);
    setPicked(answers[i] ?? null);
    setNav(false);
  };

  const toggleFlag = () => {
    setFlags((f) => (f.includes(idx) ? f.filter((x) => x !== idx) : [...f, idx]));
  };

  /* ── keyboard ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (picked === null && !q?.star && /^[1-4]$/.test(e.key)) choose(Number(e.key) - 1);
      else if (e.key === "Enter" && picked !== null) advance();
      else if (e.key === "ArrowRight" && picked !== null) advance();
      // R — сонсголын асуултыг дахин тоглуулна.
      else if ((e.key === "r" || e.key === "R") && q?.audio) speak(q.audio, doc.profile.rate);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ── сонсголтой асуулт: автоматаар тоглуулах ── */
  useEffect(() => {
    if (q?.audio) {
      const t = setTimeout(() => speak(q.audio!, doc.profile.rate), 350);
      return () => clearTimeout(t);
    }
  }, [q, doc.profile.rate]);

  const stats = useMemo(() => {
    const answered = answers.filter((a) => a !== null).length;
    const correct = answers.filter((a, i) => a !== null && a === questions[i].answer).length;
    return { answered, correct };
  }, [answers, questions]);

  if (!total) {
    return (
      <div className="grid place-items-center rounded-2xl border border-dashed border-sumi-900/15 bg-white/40 px-6 py-14 text-center">
        <span className="font-mincho text-[2.4rem] font-bold text-sumi-900/12">無</span>
        <p className="mt-2 text-body-sm font-extrabold text-sumi-700">{t.emptyQTitle}</p>
        <p className="mt-1 text-small text-sumi-500">{t.emptyQSub}</p>
        {onClose && <Button className="mt-4" onClick={onClose}>{t.backBtn}</Button>}
      </div>
    );
  }

  if (done) {
    return (
      <ResultView
        questions={questions}
        answers={answers}
        minutes={Math.max(1, Math.round((Date.now() - startRef.current) / 60000))}
        onRetry={() => {
          finishedRef.current = false;
          setIdx(0); setPicked(null); setAnswers(questions.map(() => null)); setDone(false);
          startRef.current = Date.now();
          if (options.timed) setLeft(options.timed * 60);
        }}
        onClose={onClose}
        onNext={options.onNext}
        nextLabel={options.nextLabel}
        title={options.title}
      />
    );
  }

  const isCorrect = picked !== null && picked === q.answer;
  const showReveal = options.reveal !== false && picked !== null && !q.star;
  /* Од дарааллалт бүрэн байрласан эсэх — дараагийн асуулт руу гарах нөхцөл. */
  const canAdvance = q.star ? starPick.length === q.options.length : picked !== null;
  /* Пассажтай асуултыг өргөн дэлгэцэд хоёр баганад — пассаж тусдаа гүйнэ. */
  const split = !!(options.splitView && q.passage && q.passage.length > 0);
  /* Шалгалтын горимд `analysis: "lock"` — илгээх хүртэл товч нуугдана. */
  const canAnalyse = !!q.analysis && (options.analysis !== "lock" || analysisAllowed("exam", done));
  const navSections = [...new Set(questions.map((qq) => qq.section))];
  const navList = questions.map((qq, i) => ({ qq, i })).filter(({ qq, i }) => {
    if (navFilter === "flagged") return flags.includes(i);
    if (navFilter === "all") return true;
    return qq.section === navFilter;
  });

  return (
    <div className="mx-auto max-w-3xl">
      {/* ── толгой ── */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <LevelBadge level={q.level} size="sm" />
            <Chip tone="sumi">{options.sectionLabel?.(q) ?? q.section}</Chip>
            {q.kind === "grammar" && <Chip tone="murasaki">{t.grammarChip}</Chip>}
            {q.star && <Chip tone="kin">★ {t.starChip}</Chip>}
          </div>
          <p className="mt-1.5 font-mono text-caption font-bold tabnum text-sumi-600">
            {t.questionN} {idx + 1} / {total}
            {!options.exam && stats.answered > 0 && <> · {t.correctShort} {stats.correct}</>}
          </p>
        </div>
        {left !== null && <Timer seconds={left} />}
        <div className="flex items-center gap-2">
          {(options.exam || options.navigator) && (
            <>
              <Button
                size="sm"
                variant={flags.includes(idx) ? "outline" : "ghost"}
                className={cn("min-h-11", flags.includes(idx) && "border-kin-300 bg-kin-50 text-kin-700")}
                aria-pressed={flags.includes(idx)}
                aria-label={t.flagBtn}
                onClick={toggleFlag}
              >
                🚩{flags.length > 0 ? ` ${flags.length}` : ""}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="min-h-11"
                aria-expanded={nav}
                aria-label={t.navigatorTitle}
                onClick={() => setNav((v) => !v)}
              >
                ⚏
              </Button>
            </>
          )}
          {onClose && <Button size="sm" variant="ghost" onClick={onClose}>{t.exitShort}</Button>}
        </div>
      </div>
      <Bar value={(idx + (picked !== null || answers[idx] !== null ? 1 : 0)) / total} tone="ai" height={5} />

      {/* ── асуултын навигатор (шалгалт) ── */}
      {(options.exam || options.navigator) && nav && (
        <div className="card-quiet mt-3 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-caption font-bold text-sumi-600">{t.navigatorTitle}</p>
            <span className="ml-auto text-caption text-sumi-400">
              {t.answeredN(answers.filter((a) => a !== null).length, total)}
            </span>
          </div>
          <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {[{ id: "all", label: t.navFilterAll }, ...navSections.map((s) => ({ id: s, label: s })), { id: "flagged", label: t.navFilterFlagged }].map((f) => (
              <button
                key={f.id}
                onClick={() => setNavFilter(f.id)}
                aria-pressed={navFilter === f.id}
                className={cn("min-h-11 shrink-0 rounded-lg px-3 text-caption font-bold transition",
                  navFilter === f.id ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-10">
            {navList.map(({ qq, i }) => {
              const answered = answers[i] !== null;
              const flagged = flags.includes(i);
              const graded = options.reveal === true && answered && !qq.star;
              const ok = graded && answers[i] === qq.answer;
              return (
                <button
                  key={qq.id}
                  onClick={() => goTo(i)}
                  aria-current={i === idx ? "true" : undefined}
                  aria-label={t.goToQuestion(i + 1)}
                  className={cn(
                    "relative grid min-h-11 place-items-center rounded-lg border text-small font-bold tabnum transition",
                    i === idx ? "border-shu-500 bg-shu-50 text-shu-700 ring-2 ring-shu-500/30"
                      : graded ? ok ? "border-matcha-400 bg-matcha-50 text-matcha-700" : "border-shu-300 bg-shu-50 text-shu-700"
                        : answered ? "border-sumi-900/10 bg-sumi-900 text-washi-50"
                          : "border-sumi-900/10 bg-white/70 text-sumi-500 hover:border-sumi-400",
                  )}
                >
                  {i + 1}
                  {flagged && <span aria-hidden className="absolute right-0.5 top-0 text-caption leading-none">🚩</span>}
                </button>
              );
            })}
          </div>
          {navList.length === 0 && <p className="mt-3 text-caption text-sumi-400">{t.debriefNone}</p>}
        </div>
      )}

      {/* ── асуулт ── */}
      <div key={q.id} className="card card-hero mt-5 animate-rise p-6 sm:p-7">
        <div className={cn(split && "lg:grid lg:grid-cols-2 lg:items-start lg:gap-6")}>
        {q.passage && q.passage.length > 0 && (
          <div data-testid="passage-pane" className={cn("mb-5 rounded-xl border border-sumi-900/8 bg-sumi-900/[0.03] p-4", split && "lg:mb-0 lg:max-h-[68vh] lg:overflow-y-auto")}>
            <p className="mb-2 text-caption font-bold uppercase tracking-wide text-sumi-400">{q.kind === "ai-listening" ? t.scriptLabel : t.readingPassageLabel}</p>
            {q.passage.map((line, li) => (
              <p key={li} className="mt-2 first:mt-0">
                <Furigana text={line} show={doc.profile.furigana} className="text-body leading-[1.95] text-sumi-900" />
              </p>
            ))}
          </div>
        )}
        <div className="min-w-0" data-testid="question-pane">
        <div className="flex items-start gap-4">
          {q.audio ? (
            <button
              onClick={() => speak(q.audio!, doc.profile.rate)}
              className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-ai-50 text-title text-ai-600 transition hover:bg-ai-100"
              aria-label={t.listenAgain}
            >
              🔊
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "font-jp font-bold leading-snug text-sumi-900",
                q.prompt.length <= 4 ? "text-[2.4rem]" : q.prompt.length <= 14 ? "text-title" : "text-subhead",
              )}
            >
              {q.prompt}
            </p>
            {q.promptSub && <p className="mt-1.5 text-small font-bold text-sumi-500">{q.promptSub}</p>}
            {q.needsReview && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-ai-50 px-2.5 py-1 text-caption font-bold text-ai-600">
                ⚠ {t.aiNeedsReview}
              </p>
            )}
          </div>
          {q.audio && (
            <Button size="sm" variant="ghost" onClick={() => speak(q.audio!, Math.max(0.6, doc.profile.rate - 0.25))}>{t.slowBtn}</Button>
          )}
        </div>

        {/* ── ★ од дараалал ── */}
        {q.star ? (
          <div className="mt-6" data-testid="star-order">
            <p className="text-caption font-bold uppercase tracking-[0.2em] text-sumi-400">{t.starSlots}</p>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {Array.from({ length: q.options.length }, (_, slot) => {
                const piece = starPick[slot];
                return (
                  <button
                    key={slot}
                    data-testid="star-slot"
                    onClick={() => removeStar(slot)}
                    disabled={piece === undefined}
                    aria-label={piece !== undefined ? t.starRemove(q.options[piece] ?? "") : t.starEmptySlot(slot + 1)}
                    className={cn(
                      "grid min-h-[72px] w-full place-items-center rounded-xl border-2 p-2 text-center font-jp text-small leading-snug transition",
                      piece === undefined ? "border-dashed border-sumi-900/15 bg-sumi-900/[0.02] text-sumi-300"
                        : "border-kin-300 bg-kin-50/70 text-sumi-900 hover:border-kin-400",
                    )}
                  >
                    {piece === undefined ? <span className="font-mono text-caption">{slot + 1}</span> : q.options[piece]}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {q.options.map((piece, i) => {
                const placed = starPick.includes(i);
                return (
                  <button
                    key={i}
                    data-testid="star-part"
                    onClick={() => placeStar(i)}
                    disabled={placed}
                    className={cn(
                      "min-h-11 rounded-lg border px-3 py-2 font-jp text-body font-semibold transition",
                      placed ? "border-sumi-900/8 bg-sumi-900/5 text-sumi-300" : "border-sumi-900/12 bg-white/80 text-sumi-900 hover:border-ai-400",
                    )}
                  >
                    {piece}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-caption leading-relaxed text-sumi-500">{t.starHint}</p>
          </div>
        ) : (
        <div className="mt-6 space-y-2.5">
          {q.options.map((o, i) => {
            const isAnswer = i === q.answer;
            const isPicked = picked === i;
            return (
              <button
                key={i}
                onClick={() => choose(i)}
                disabled={picked !== null}
                className={cn(
                  "flex w-full items-center gap-3.5 rounded-xl border-2 px-4 py-3.5 text-left transition-all",
                  picked === null && "border-sumi-900/10 bg-white/70 hover:-translate-y-0.5 hover:border-ai-400 hover:bg-white",
                  showReveal && isAnswer && "border-matcha-400 bg-matcha-50",
                  showReveal && isPicked && !isAnswer && "animate-[shake_0.4s] border-shu-400 bg-shu-50",
                  picked !== null && !isAnswer && !isPicked && "border-sumi-900/8 bg-white/40 opacity-60",
                )}
              >
                <span className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-lg font-mono text-small font-extrabold",
                  showReveal && isAnswer ? "bg-matcha-500 text-white"
                    : showReveal && isPicked ? "bg-shu-500 text-white"
                    : "bg-sumi-900/6 text-sumi-600",
                )}>
                  {showReveal && isAnswer ? "✓" : showReveal && isPicked ? "✕" : i + 1}
                </span>
                <Furigana text={o} className="text-body font-semibold text-sumi-900" show={false} />
              </button>
            );
          })}
        </div>
        )}

        {/* ── тайлбар ── */}
        {showReveal && (
          <div className={cn("mt-5 animate-pop rounded-2xl border p-4", isCorrect ? "border-matcha-200 bg-matcha-50" : "border-shu-200 bg-shu-50")}>
            <p className={cn("text-body-sm font-extrabold", isCorrect ? "text-matcha-600" : "text-shu-700")}>
              {isCorrect ? `✓ ${t.correct2}` : `✕ ${t.wrong2}`}
            </p>
            {q.explain && (
              <p className="mt-2 whitespace-pre-line text-body-sm leading-relaxed text-sumi-700">{q.explain}</p>
            )}
            {q.example?.ja && (
              <div className="mt-3 border-t border-sumi-900/8 pt-3">
                <p className="text-caption font-bold uppercase tracking-wide text-sumi-400">{t.exampleLabel}</p>
                <p className="mt-1"><Furigana text={q.example.ja} className="text-body font-semibold text-sumi-900" /></p>
                {(q.example.mn || q.example.en) && (
                  <p className="mt-1 text-small text-sumi-600">{language === "en" ? q.example.en ?? q.example.mn : q.example.mn ?? q.example.en}</p>
                )}
              </div>
            )}
            {(q.refId || q.refKanji) && (
              <a
                href={href(q.refKanji ? "kanji" : "vocab", q.refKanji ?? q.refId!)}
                className="mt-3 inline-block text-small font-bold text-ai-600 underline underline-offset-4"
              >
                {q.refKanji ? t.kanjiDetailLink : t.wordDetailLink}
              </a>
            )}
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          {canAdvance ? (
            <Button size="lg" onClick={() => advance()} className="flex-1 sm:flex-none">
              {idx + 1 >= total ? t.finishBtn2 : t.nextBtn}
            </Button>
          ) : (
            <p className="text-small text-sumi-600">{q.star ? t.starPickHint : t.chooseAnswer}</p>
          )}
          {!canAdvance && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => (idx + 1 >= total ? finish(answers.slice()) : advance())}
            >
              {idx + 1 >= total ? t.finishShort : t.skipBtn}
            </Button>
          )}
          {picked !== null && idx + 1 < total && (
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => finish(answers.slice())}>{t.finishShort}</Button>
          )}
        </div>

        {canAnalyse && (
          <div className="mt-4">
            <Button variant="outline" size="sm" onClick={() => setShowAnalysis((v) => !v)} aria-expanded={showAnalysis}>
              {showAnalysis ? t.analysisHide : t.analysisShow}
            </Button>
            {showAnalysis && <AnalysisPanel q={q} />}
          </div>
        )}
        </div>
        </div>
      </div>
    </div>
  );
}

function Timer({ seconds }: { seconds: number }) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  const low = seconds < 120;
  return (
    <div className={cn("flex items-center gap-2 rounded-xl border px-3 py-1.5", low ? "animate-pulse border-shu-200 bg-shu-50" : "border-sumi-900/10 bg-white/70")}>
      <span className="text-small">⏱</span>
      <span className={cn("font-mono text-body font-extrabold tabnum", low ? "text-shu-600" : "text-sumi-900")}>
        {String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
      </span>
    </div>
  );
}

/* ─────────────── Үр дүн ─────────────── */
export function ResultView({
  questions, answers, minutes, onRetry, onClose, onNext, nextLabel, title,
}: {
  questions: Question[];
  answers: (number | null)[];
  minutes: number;
  onRetry: () => void;
  onClose?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  title?: string;
}) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const correct = questions.reduce((a, q, i) => a + (answers[i] === q.answer ? 1 : 0), 0);
  const total = questions.length;
  const pct = total ? correct / total : 0;

  const bySection = useMemo(() => {
    const m = new Map<string, { correct: number; total: number }>();
    questions.forEach((q, i) => {
      const cur = m.get(q.section) ?? { correct: 0, total: 0 };
      cur.total += 1;
      if (answers[i] === q.answer) cur.correct += 1;
      m.set(q.section, cur);
    });
    return [...m.entries()].map(([name, v]) => ({ name, ...v, pct: v.correct / Math.max(1, v.total) }));
  }, [questions, answers]);

  const wrong = questions.filter((q, i) => answers[i] !== q.answer);
  const weakest = [...bySection].sort((a, b) => a.pct - b.pct)[0];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="card card-hero p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-6">
          <Ring value={pct} size={110} stroke={9} tone={pct >= 0.6 ? "matcha" : pct >= 0.4 ? "kin" : "shu"}>
            <div className="text-center">
              <p className="font-mono text-title font-extrabold leading-none tabnum text-sumi-900">{Math.round(pct * 100)}%</p>
              <p className="mt-0.5 text-caption font-bold text-sumi-600">{t.pointsUnit}</p>
            </div>
          </Ring>
          <div className="min-w-0 flex-1">
            <p className="text-caption font-medium tracking-[0.18em] text-sumi-400">{t.termResult}</p>
            <h2 className="mt-1 text-lead font-extrabold">{title ?? t.resultTitle}</h2>
            <p className="mt-2 text-body-sm text-sumi-600">
              {t.resultOf(correct, total, minutes)}
            </p>
            <p className="mt-1 text-caption text-sumi-600">{t.practiceScoreNote}</p>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {bySection.map((s) => (
            <div key={s.name}>
              <div className="flex items-baseline justify-between">
                <span className="text-small font-bold text-sumi-700">{s.name}</span>
                <span className="font-mono text-caption font-bold tabnum text-sumi-500">{s.correct}/{s.total} · {Math.round(s.pct * 100)}%</span>
              </div>
              <Bar value={s.pct} tone={s.pct >= 0.7 ? "matcha" : s.pct >= 0.5 ? "kin" : "shu"} className="mt-1.5" height={7} />
            </div>
          ))}
        </div>

        {weakest && weakest.pct < 0.7 && (
          <div className="mt-6 rounded-2xl border border-kin-200 bg-kin-50 p-4">
            <p className="text-body-sm font-extrabold text-kin-600">{t.weakest(weakest.name)}</p>
            <p className="mt-1 text-small leading-relaxed text-sumi-600">{t.weakestSub(Math.round(weakest.pct * 100))}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(`quiz?mode=mixed&level=${questions[0]?.level ?? "N5"}`)}>{t.mixedDrill}</Button>
              <Button size="sm" variant="outline" onClick={() => navigate("review")}>{t.srsReviewBtn}</Button>
              <Button size="sm" variant="outline" onClick={() => navigate("mistakes")}>{t.mistakesBtn}</Button>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Button onClick={onRetry}>{t.retryBtn}</Button>
          {onNext && <Button variant="outline" onClick={onNext}>{nextLabel ?? t.nextSectionBtn}</Button>}
          {onClose && <Button variant="ghost" onClick={onClose}>{t.exitShort}</Button>}
          <Button variant="ghost" className="ml-auto" onClick={() => navigate("progress")}>{t.viewProgressBtn}</Button>
        </div>
      </div>

      {wrong.length > 0 && (
        <div className="card card-quiet p-5">
          <p className="text-body-sm font-extrabold text-sumi-900">{t.wrongTitle(wrong.length)}</p>
          <ul className="mt-3 divide-y divide-sumi-900/8">
            {wrong.map((q) => {
              const i = questions.indexOf(q);
              return (
                <li key={q.id} className="py-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-shu-50 text-caption text-shu-600">✕</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-jp text-body font-bold text-sumi-900">{q.prompt}</p>
                      {q.promptSub && <p className="text-caption text-sumi-500">{q.promptSub}</p>}
                      <p className="mt-1 text-small text-sumi-600">
                        {t.correctLabel} <span className="font-bold text-matcha-600">{answerText(q, q.answer)}</span>
                        {answers[i] !== null && <> · {t.yourAnswerLabel} <span className="font-bold text-shu-600">{answerText(q, answers[i])}</span></>}
                        {answers[i] === null && <> · {t.unanswered}</>}
                      </p>
                      {q.analysis && (
                        <details className="mt-2">
                          <summary className="min-h-11 cursor-pointer py-2 text-caption font-bold text-ai-600">{t.analysisShow}</summary>
                          <AnalysisPanel q={q} />
                        </details>
                      )}
                    </div>
                    <span className="shrink-0 text-caption text-sumi-400">{relTime(Date.now(), language)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-caption text-sumi-500">
            {t.loggedPre}<a href={href("mistakes")} className="font-bold text-ai-600 underline underline-offset-4">{t.loggedLink}</a>{t.loggedPost}
          </p>
        </div>
      )}
    </div>
  );
}
