import { useEffect, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { navigate, useQuery } from "../lib/router";
import { useStore } from "../lib/store";
import { READING, loadFullData } from "../lib/data";
import { EXAM_BLUEPRINTS, buildExam, scoreExam, sectionPassMark, type Question } from "../lib/study";
import {
  SPRINTS, assessJlpt, assessSprint, buildSprint, clock, pacingReport,
  type ExamAssessment, type SprintDef, type SprintId,
} from "../lib/jlpt";
import {
  DRAFT_VERSION, clearExamDraft, readExamDraft, saveExamDraft, type DraftResult, type DraftSection,
} from "../lib/examSession";
import type { ExamMode, ExamReviewItem } from "../lib/doc";
import type { Level } from "../lib/types";
import { LEVELS } from "../lib/types";
import { LEVEL_LABEL } from "../lib/text";
import { LEVEL_META } from "../data/levels";
import { Button, Card, Chip, LevelBadge, SectionTitle, Spinner } from "../components/ui";
import { QuizRunner, answerText, type QuizResult } from "../components/QuizRunner";
import { ExamDebrief, type DebriefPacing } from "../components/ExamDebrief";
import { AiExamPanel } from "../components/AiExamPanel";
import { N2Packs } from "../components/N2Packs";
import { ScoreCalculator } from "../components/ScoreCalculator";
import { loadN2Day, loadN2Pack, n2DayMeta, n2PackMeta } from "../lib/n2packs";
import { scoreWeighted, type WeightedResult } from "../lib/examPack";
import { saveRun } from "../lib/bootcamp";
import { ui } from "../lib/i18n";

type Stage = "pick" | "running" | "sectionResult" | "final" | "ai";

export default function MockExam() {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const { query } = useQuery();
  const [level, setLevel] = useState<Level>((query.level as Level) || (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current));
  const [stage, setStage] = useState<Stage>("pick");
  const [secIdx, setSecIdx] = useState(0);
  const [sections, setSections] = useState<DraftSection[]>([]);
  const [results, setResults] = useState<DraftResult[]>([]);
  const [answersBySec, setAnswersBySec] = useState<(number | null)[][]>([]);
  const [idxBySec, setIdxBySec] = useState<number[]>([]);
  /** Хэсэг бүрийн асуулт тус бүрийн цаг — pacing телеметр. */
  const [spentBySec, setSpentBySec] = useState<number[][]>([]);
  /** Хэсэг бүрийн 🚩 тэмдэглэсэн асуултууд. */
  const [flagsBySec, setFlagsBySec] = useState<number[][]>([]);
  const [mode, setMode] = useState<ExamMode>("full");
  const [sprintId, setSprintId] = useState<SprintId | null>(null);
  const [review, setReview] = useState<ExamReviewItem[]>([]);
  const [assessment, setAssessment] = useState<ExamAssessment | null>(null);
  const [pacing, setPacing] = useState<DebriefPacing[]>([]);
  const [raw, setRaw] = useState({ correct: 0, total: 0 });
  const [finishedMinutes, setFinishedMinutes] = useState<number | null>(null);
  const [emptySprint, setEmptySprint] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  /** AI-аар үүсгэсэн дасгалын асуултууд (шалгалтын түүхэнд орохгүй). */
  const [aiQuestions, setAiQuestions] = useState<Question[]>([]);
  /** N2 таамаг багц / хөтөлбөрийн өдөр идэвхтэй эсэх. */
  const [packId, setPackId] = useState<string | null>(null);
  const [packMode, setPackMode] = useState<"exam" | "practice">("exam");
  const [bootDay, setBootDay] = useState<number | null>(null);
  const [weighted, setWeighted] = useState<WeightedResult | null>(null);
  /** Хуудасны 4 хэсэг — урт жагсаалтын оронд таб. */
  const [tab, setTab] = useState<"exam" | "packs" | "calc" | "ai">("exam");
  /** Өмнө үүсгэсэн асуултууд — дараагийн AI дасгал эдгээрийг давтахгүй. */
  const aiSeenRef = useRef<string[]>([]);
  const mountedRef = useRef(false);
  /** Зурваснаас сэргээсний дараагийн түвшний эффектийг алгасах. */
  const restoredRef = useRef(false);
  /** Шалгалтын үр дүнг нэг л удаа бүртгэх. */
  const recordedRef = useRef(false);

  const bp = EXAM_BLUEPRINTS[level];
  const meta = LEVEL_META[level];
  const isSprint = mode === "sprint";
  const displayName = (s: DraftSection["section"]) =>
    language === "en" ? s.nameEn ?? s.name : s.name;

  /* `#/mock?level=N2` гүн холбоос нь аль хэдийн нээлттэй байсан ч түвшинг сольж өгнө. */
  useEffect(() => {
    const wanted = query.level as Level | undefined;
    if (!wanted || !(LEVELS as string[]).includes(wanted)) return;
    if (stage !== "pick") return;
    setLevel((cur) => (cur === wanted ? cur : wanted));
  }, [query.level, stage]);

  /* Түвшин солиход өмнөх шалгалтын зурвас хүчингүй болно. */
  useEffect(() => {
    if (!mountedRef.current) { mountedRef.current = true; return; }
    if (restoredRef.current) { restoredRef.current = false; return; }
    setStage("pick");
    setSecIdx(0);
    setResults([]);
    setAnswersBySec([]);
    setIdxBySec([]);
    setSpentBySec([]);
    setFlagsBySec([]);
    setResumed(false);
    clearExamDraft(sessionStorage);
  }, [level]);

  /* Refresh хийсэн бол дуусаагүй БҮТЭН шалгалтыг (хариулт, хэсэг, цаг) сэргээнэ. */
  useEffect(() => {
    const draft = readExamDraft(sessionStorage);
    if (!draft) return;
    restoredRef.current = true;
    setMode("full");
    setLevel(draft.level);
    setStage(draft.stage);
    setSecIdx(draft.secIdx);
    setSections(draft.sections);
    setResults(draft.results);
    setAnswersBySec(draft.answers);
    setIdxBySec(draft.index);
    setStartedAt(draft.startedAt);
    setResumed(true);
  }, []);

  /* Бүтэн шалгалтын явцыг тогтмол хадгална — sprint богино тул зурвасгүй. */
  useEffect(() => {
    if (mode !== "full") return;
    if (stage !== "running" && stage !== "sectionResult") return;
    if (!sections.length) return;
    saveExamDraft(sessionStorage, {
      v: DRAFT_VERSION, level, stage: stage as "running" | "sectionResult", secIdx, startedAt,
      updatedAt: Date.now(), sections, results, answers: answersBySec, index: idxBySec,
    });
  }, [mode, stage, level, secIdx, startedAt, sections, results, answersBySec, idxBySec]);

  const blankAnswers = (built: DraftSection[]) => built.map((s) => s.questions.map(() => null));

  const resetAttempt = (nextSections: DraftSection[]) => {
    clearExamDraft(sessionStorage);
    setSections(nextSections);
    setSecIdx(0);
    setResults([]);
    setAnswersBySec(blankAnswers(nextSections));
    setIdxBySec(nextSections.map(() => 0));
    setSpentBySec(nextSections.map((s) => s.questions.map(() => 0)));
    setFlagsBySec(nextSections.map(() => []));
    setReview([]);
    setAssessment(null);
    setPacing([]);
    setRaw({ correct: 0, total: 0 });
    setStartedAt(Date.now());
    setFinishedMinutes(null);
    setResumed(false);
    setEmptySprint(false);
    recordedRef.current = false;
    setStage("running");
  };

  const start = async () => {
    setLoading(true);
    const data = await loadFullData();
    const built = buildExam(bp, { vocab: data.vocab, kanji: data.kanji, grammar: data.grammar, reading: READING }, language);
    setMode("full");
    setSprintId(null);
    resetAttempt(built);
    setLoading(false);
  };

  const startSprint = async (def: SprintDef) => {
    setLoading(true);
    const data = await loadFullData();
    const built = buildSprint(def, level, {
      vocab: data.vocab, kanji: data.kanji, grammar: data.grammar, reading: READING,
    }, language);
    setLoading(false);
    if (!built.questions.length) {
      setEmptySprint(true);
      return;
    }
    setMode("sprint");
    setSprintId(def.id);
    resetAttempt([built]);
  };

  /* ── N2 таамаг багц / 7 хоногийн хөтөлбөр ── */
  const startPack = async (id: string, how: "exam" | "practice") => {
    const meta = n2PackMeta(id);
    if (!meta) return;
    setLoading(true);
    try {
      const qs = await loadN2Pack(id);
      setMode("sprint");
      setSprintId(null);
      setPackId(id);
      setPackMode(how);
      setBootDay(null);
      setWeighted(null);
      resetAttempt([{
        section: {
          id: `n2-${id}`,
          name: language === "en" ? meta.titleEn : meta.title,
          nameEn: meta.titleEn,
          jp: "予想",
          minutes: meta.minutes,
          max: 120,
          count: qs.length,
          modes: [],
        },
        questions: qs,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const startDay = async (day: number) => {
    const meta = n2DayMeta(day);
    if (!meta) return;
    setLoading(true);
    try {
      const qs = await loadN2Day(day);
      setMode("sprint");
      setSprintId(null);
      setPackId(null);
      setPackMode("practice");
      setBootDay(day);
      setWeighted(null);
      resetAttempt([{
        section: {
          id: `n2-day-${day}`,
          name: meta.shortTitle,
          nameEn: meta.shortTitle,
          jp: `DAY ${day}`,
          minutes: meta.timeMin,
          max: 60,
          count: qs.length,
          modes: [],
        },
        questions: qs,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const current = sections[secIdx];

  const finalize = (
    allResults: DraftResult[],
    answers: (number | null)[][],
    spent: number[][],
    flags: number[][],
    quizMinutes: number,
    weightedOverride?: WeightedResult | null,
  ) => {
    const w = weightedOverride ?? null;
    /* Таймер ба товч зэрэг дуудсан ч давхар бүртгэхгүй. */
    if (recordedRef.current) return;
    recordedRef.current = true;

    const minutes = Math.max(1, quizMinutes || Math.round((Date.now() - startedAt) / 60000));
    const scored = scoreExam(bp, allResults, minutes);
    let judged = mode === "sprint" && scored.sections[0]
      ? assessSprint(level, scored.sections[0])
      : assessJlpt(level, scored.sections, scored.total);
    /* N2 багцын шалгалт — жинтэй оноог хэсэг тус бүрээр (0–60) харуулна. */
    if (packId && w) {
      const rows = w.sections.filter((s) => s.weightedTotal > 0).map((s) => {
        const name = s.key === "reading" ? "読解" : s.key === "listening" ? "聴解" : "言語知識";
        return { name, correct: s.correct, total: s.total, score: s.score, max: 60 };
      });
      const total = w.total;
      judged = {
        scale: "jlpt",
        level: "N2",
        total,
        max: w.max,
        passTotal: 0,
        sections: rows.map((r) => ({ ...r, mark: 19, below: r.score < 19, failBy: Math.max(0, 19 - r.score) })),
        failed: [],
        passed: w.passed,
        totalPassedSectionFailed: false,
        verdict: w.passed ? "pass" : total >= w.max * 0.85 ? "borderline" : "at-risk",
      };
      judged.failed = judged.sections.filter((s) => s.below);
    }

    const items: ExamReviewItem[] = sections.flatMap((s, si) =>
      s.questions.map((q, qi) => {
        const code = answers[si]?.[qi] ?? null;
        return {
          sid: s.section.id,
          prompt: q.prompt,
          given: answerText(q, code),
          correct: answerText(q, q.answer),
          explain: q.explain,
          flagged: flags[si]?.includes(qi) ?? false,
          spentMs: spent[si]?.[qi] ?? 0,
          ok: code === q.answer,
          star: !!q.star,
        };
      }),
    );

    const pace: DebriefPacing[] = sections.map((s, si) => ({
      id: s.section.id,
      name: displayName(s.section),
      report: pacingReport(s.section.minutes, s.questions.length, spent[si] ?? []),
    }));

    actions.recordExam({
      id: `ex-${Date.now()}`,
      level: packId ? "N2" : level,
      at: Date.now(),
      sections: scored.sections,
      total: judged.total,
      max: judged.max,
      passed: judged.passed,
      minutes,
      mock: mode === "full",
      mode,
      sprint: sprintId ?? packId ?? (bootDay ? `day-${bootDay}` : undefined),
      verdict: judged.verdict,
      review: items,
    });

    setFinishedMinutes(minutes);
    setAssessment(judged);
    setWeighted(w);
    setReview(items);
    setPacing(pace);
    setRaw(scored.raw);
    clearExamDraft(sessionStorage);
    setStage("final");
  };

  const onFinishSection = (r: QuizResult) => {
    if (!current) return;
    const next = [...results, { section: current.section, correct: r.correct, total: r.total, timedOut: r.timedOut }];
    const nextAnswers = answersBySec.slice();
    nextAnswers[secIdx] = r.answers ?? answersBySec[secIdx] ?? current.questions.map(() => null);
    const nextSpent = spentBySec.slice();
    nextSpent[secIdx] = r.spentMs ?? spentBySec[secIdx] ?? [];
    const nextFlags = flagsBySec.slice();
    nextFlags[secIdx] = r.flagged ?? flagsBySec[secIdx] ?? [];

    setResults(next);
    setAnswersBySec(nextAnswers);
    setSpentBySec(nextSpent);
    setFlagsBySec(nextFlags);

    /* 7 хоногийн хөтөлбөр ба дасгалын горим — QuizRunner-ийн үр дүн хэвээр.
       Алдаа нь QuizRunner-ээс Алдааны дэвтэрт автоматаар орсон. */
    if (bootDay) {
      saveRun({ day: bootDay, correct: r.correct, total: r.total, at: Date.now() });
      return;
    }
    if (packId && packMode === "practice") return;

    const w = packId && packMode === "exam"
      ? scoreWeighted("N2", current.questions.map((qq, i) => ({
        weight: qq.analysis?.weight ?? 1,
        bucket: (qq.analysis?.bucket ?? "lang") as "lang" | "reading",
        correct: r.answers?.[i] === qq.answer,
      })))
      : null;

    if (!isSprint && next.length < sections.length) {
      setStage("sectionResult");
      return;
    }
    finalize(next, nextAnswers, nextSpent, nextFlags, r.minutes, w);
  };

  /* ── эцсийн дүгнэлт ── */
  if (stage === "final" && assessment) {
    const sprintDef = SPRINTS.find((s) => s.id === sprintId);
    const packMeta = packId ? n2PackMeta(packId) : undefined;
    const title = packMeta
      ? `N2 · ${language === "en" ? packMeta.titleEn : packMeta.title}`
      : isSprint && sprintDef
        ? `${level} · ${sprintDef.name}`
        : `${level} · ${language === "en" ? bp.titleEn : bp.title}`;
    return (
      <ExamDebrief
        level={packMeta ? "N2" : level}
        title={title}
        assessment={assessment}
        review={review}
        pacing={pacing}
        weighted={weighted}
        minutes={finishedMinutes ?? 0}
        raw={raw}
        onRetake={() => {
          if (packId) { void startPack(packId, "exam"); return; }
          setStage("pick"); setResults([]); setSecIdx(0); setResumed(false);
        }}
        onExit={() => { setStage("pick"); setPackId(null); setBootDay(null); setWeighted(null); }}
      />
    );
  }

  /* ── хэсэг хоорондын завсарлага (бүтэн шалгалт) ── */
  if (stage === "sectionResult") {
    const last = results[results.length - 1];
    const spent = spentBySec[secIdx] ?? [];
    const pace = last ? pacingReport(last.section.minutes, last.total, spent) : null;
    return (
      <div className="mx-auto max-w-xl">
        <Card className="text-center">
          <span className="font-mincho text-[2.6rem] font-bold text-ai-500">区</span>
          <h2 className="mt-2 text-heading font-extrabold">{t.sectionDone(last ? displayName(last.section) : "")}</h2>
          <p className="mt-2 text-body-sm text-sumi-600">
            {last.correct} / {last.total} зөв · {Math.round((last.correct / Math.max(1, last.total)) * 100)}%
          </p>
          {pace && (
            <p className="mt-2 font-mono text-caption tabnum text-sumi-500">
              {t.examPaceTarget(clock(pace.budgetMs))} · {t.examPaceSpent(clock(pace.spentMs))}
              {" · "}
              <span className={pace.onPace ? "text-matcha-600" : "text-shu-600"}>
                {pace.onPace ? t.examPaceUnder(clock(-pace.deltaMs)) : t.examPaceOver(clock(pace.deltaMs))}
              </span>
            </p>
          )}
          <p className="mt-4 rounded-xl bg-sumi-900/[0.045] px-4 py-3 text-small leading-relaxed text-sumi-600">
            {t.afterExamNote}
          </p>
          {last?.timedOut && (
            <p className="mt-2 rounded-xl border border-kin-200 bg-kin-50 px-4 py-2 text-caption font-bold text-kin-700">
              {t.examAutoSubmitted}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => { setSecIdx(secIdx + 1); setStage("running"); }}>
              {t.nextSection(sections[secIdx + 1] ? displayName(sections[secIdx + 1].section) : "")}
            </Button>
            <Button variant="ghost"
              onClick={() => finalize(
                results,
                answersBySec,
                spentBySec,
                flagsBySec,
                Math.max(1, Math.round((Date.now() - startedAt) / 60000)),
              )}>
              {t.finishAll}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  /* ── AI дасгал (шалгалтын оноонд орохгүй, тайлбартай сургалтын горим) ── */
  if (stage === "ai" && aiQuestions.length) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <LevelBadge level={level} size="sm" />
          <Chip tone="ai">AI</Chip>
          <span className="text-small text-sumi-500">
            {language === "en"
              ? "AI-generated practice — not an official JLPT exam"
              : "AI үүсгэсэн дасгал — албан ёсны JLPT шалгалт биш"}
          </span>
        </div>
        <QuizRunner
          questions={aiQuestions}
          options={{ reveal: true, title: `${level} · AI`, sectionLabel: (q) => q.section }}
          onClose={() => { setStage("pick"); setAiQuestions([]); }}
        />
      </div>
    );
  }

  if (stage === "running" && current) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <LevelBadge level={level} size="sm" />
          <Chip tone={isSprint ? "kin" : "shu"}>{isSprint ? t.examModeChipSprint : t.examModeChipFull}</Chip>
          <span className="text-small text-sumi-500">
            {t.sectionN(secIdx + 1, sections.length, displayName(current.section), current.section.jp)}
          </span>
          <span className="ml-auto text-caption text-sumi-600">
            {t.spentN(Math.round((Date.now() - startedAt) / 60000))}
          </span>
        </div>
        <QuizRunner
          key={`${secIdx}-${mode}-${packId ?? ""}-${bootDay ?? ""}`}
          questions={current.questions}
          options={{
            timed: packId || bootDay ? (packMode === "exam" ? current.section.minutes : undefined) : current.section.minutes,
            reveal: packId || bootDay ? packMode === "practice" : false,
            exam: packId || bootDay ? packMode === "exam" : true,
            splitView: true,
            navigator: !!(packId || bootDay),
            analysis: packId || bootDay ? (packMode === "practice" ? "allow" : "lock") : "allow",
            mistakeSource: isSprint ? "sprint" : "exam",
            title: packId || bootDay
              ? displayName(current.section)
              : `${language === "en" ? bp.titleEn : bp.title} · ${displayName(current.section)}`,
            sectionLabel: () => displayName(current.section),
            initialAnswers: answersBySec[secIdx],
            initialIndex: idxBySec[secIdx],
            onProgress: (p) => {
              setAnswersBySec((prev) => { const next = prev.slice(); next[secIdx] = p.answers; return next; });
              setIdxBySec((prev) => { const next = prev.slice(); next[secIdx] = p.index; return next; });
            },
            onFinish: (r) => onFinishSection(r),
          }}
          onClose={() => {
            clearExamDraft(sessionStorage);
            setStage("pick");
            setResults([]);
            setSecIdx(0);
            setResumed(false);
            setPackId(null);
            setBootDay(null);
            setWeighted(null);
          }}
        />
      </div>
    );
  }

  /* ── эхлэх дэлгэц ── */
  return (
    <div className="space-y-6">
      <div>
        <p className="font-jp text-caption tracking-[0.3em] text-shu-500">模擬試験</p>
        <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.mockHero}</h1>
        <p className="mt-1.5 max-w-3xl text-body-sm leading-relaxed text-sumi-600">
          {t.mockHeroSub}
        </p>
        <p className="mt-3 rounded-xl bg-kin-50 px-4 py-3 text-small leading-relaxed text-kin-700">
          {t.mockWarn}
        </p>
        <details className="mt-2 rounded-xl border border-sumi-900/10 bg-white/60 px-3.5 py-2">
          <summary className="min-h-11 cursor-pointer py-2 text-caption font-bold text-sumi-600">{t.mockTechNote}</summary>
          <p className="text-caption leading-relaxed text-sumi-600">{t.examListeningTts}</p>
          <p className="mt-1 text-caption leading-relaxed text-sumi-600">{t.sprintListeningGate}</p>
        </details>
        {resumed && (
          <p className="mt-3 rounded-xl border border-ai-200 bg-ai-50 px-4 py-3 text-small font-bold text-ai-700">
            {t.examResumed}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {LEVELS.map((l) => {
          const m = LEVEL_META[l];
          const on = l === level;
          return (
            <button key={l} onClick={() => setLevel(l)}
              className={cn("card p-4 text-left transition hover:-translate-y-0.5",
                on ? "border-shu-400 bg-shu-50/60 ring-2 ring-shu-500/15" : "")}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-lead font-extrabold">{l}</span>
                {on && <Chip tone="shu">{t.selected}</Chip>}
              </div>
              <p className="mt-1 text-caption font-bold text-sumi-600">{LEVEL_LABEL[language][l]}</p>
              <p className="mt-2 text-caption text-sumi-600">{t.kanjiNWords(m.kanji, m.vocab)}</p>
            </button>
          );
        })}
      </div>

      <div role="tablist" aria-label={t.mockTabsLabel} className="flex flex-wrap gap-1.5">
        {([
          { id: "exam", label: t.mockTabExam },
          { id: "packs", label: t.mockTabPacks },
          { id: "calc", label: t.mockTabCalc },
          { id: "ai", label: t.mockTabAi },
        ] as const).map((tb) => (
          <button
            key={tb.id}
            role="tab"
            type="button"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={cn(
              "min-h-11 rounded-xl px-4 text-small font-bold transition",
              tab === tb.id ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900",
            )}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "exam" && (
      <>
      <SectionTitle jp="モード" title={t.examModeTitle} />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        {/* ── Бүтэн симуляц ── */}
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="shu">{t.examModeChipFull}</Chip>
            <span className="font-mono text-caption tabnum text-sumi-500">
              {t.totalQ(bp.sections.reduce((a, s2) => a + s2.count, 0), bp.minutes)}
            </span>
          </div>
          <h3 className="mt-2 text-heading font-extrabold">{t.examModeFull}</h3>
          <p className="mt-1 text-small leading-relaxed text-sumi-600">{t.examModeFullSub}</p>

          <div className="mt-4 space-y-2.5">
            {bp.sections.map((s, i) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-sumi-900/8 bg-white/60 p-3.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sumi-900 font-mono text-small font-bold text-washi-50">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-body-sm font-extrabold">{displayName(s)} <span className="font-jp text-sumi-400">{s.jp}</span></p>
                  <p className="mt-0.5 text-caption text-sumi-500">
                    {s.count} {t.qUnit} · {s.minutes} {t.minutes} · {t.maxScore} {s.max} · {t.sectionMin} {sectionPassMark(s.max)}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-small text-sumi-500">{language === "en" ? bp.noteEn : bp.note}</p>
          <p className="mt-1 text-caption text-sumi-600">
            {t.examScaleLine(bp.sections.reduce((a, s2) => a + s2.max, 0), bp.passTotal)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="lg" onClick={start} disabled={loading}>{loading ? t.preparing : t.startExam}</Button>
            <Button variant="outline" size="lg" onClick={() => navigate(`quiz?level=${level}`)}>{t.practiceFirst}</Button>
          </div>
        </Card>

        {/* ── Sprint ── */}
        <Card>
          <Chip tone="kin">{t.examModeChipSprint}</Chip>
          <h3 className="mt-2 text-heading font-extrabold">{t.examModeSprint}</h3>
          <p className="mt-1 text-small leading-relaxed text-sumi-600">{t.examModeSprintSub}</p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
            {SPRINTS.map((sp) => (
              <button
                key={sp.id}
                onClick={() => void startSprint(sp)}
                disabled={loading}
                className="flex min-h-11 items-start gap-3 rounded-xl border border-sumi-900/10 bg-white/70 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-kin-400 disabled:opacity-50"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-kin-50 font-mincho text-body font-bold text-kin-600">
                  {sp.jp}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-2">
                    <span className="text-small font-extrabold text-sumi-900">{language === "en" ? sp.nameEn : sp.name}</span>
                    <span className="font-mono text-caption tabnum text-sumi-400">{t.sprintMinutes(sp.minutes)}</span>
                  </span>
                  <span className="mt-0.5 block text-caption leading-snug text-sumi-600">
                    {language === "en" ? sp.descEn : sp.desc}
                  </span>
                </span>
                <span aria-hidden className="text-caption font-bold text-kin-600">{t.startSprint}</span>
              </button>
            ))}
          </div>
          {emptySprint && (
            <p className="mt-3 rounded-xl border border-kin-200 bg-kin-50 px-3.5 py-2.5 text-small text-kin-700">
              {t.emptyQSub}
            </p>
          )}
        </Card>
      </div>
      </>
      )}

      {tab === "packs" && (
        <N2Packs
          level={level}
          busy={loading}
          onStartPack={(id, how) => void startPack(id, how)}
          onStartDay={(day) => void startDay(day)}
        />
      )}

      {tab === "calc" && <ScoreCalculator level={level} />}

      {tab === "ai" && (
        <AiExamPanel
          level={level}
          language={language}
          mistakes={doc.mistakes.slice(0, 10).map((m) => m.prompt)}
          avoid={aiSeenRef.current}
          onStart={(qs) => {
            aiSeenRef.current = [...aiSeenRef.current, ...qs.map((q) => q.prompt)].slice(-40);
            setAiQuestions(qs);
            setStage("ai");
          }}
        />
      )}

      {tab === "exam" && (
        <>
      {doc.exams.length > 0 && (
        <Card>
          <SectionTitle jp="受験履歴" title={t.pastExams} />
          <ul className="divide-y divide-sumi-900/8">
            {doc.exams.slice(0, 8).map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                <LevelBadge level={e.level} size="sm" />
                <span className="text-small font-bold">{e.total}/{e.max}</span>
                <Chip tone={e.verdict === "pass" || e.passed ? "matcha" : e.verdict === "borderline" ? "kin" : "shu"}>
                  {e.verdict === "pass" || (e.passed && !e.verdict) ? t.passedC : e.verdict === "borderline" ? t.examVerdictBorder : t.failedC}
                </Chip>
                <Chip tone="sumi">{e.mode === "sprint" ? t.examHistorySprint : t.examHistoryFull}</Chip>
                <span className="text-caption text-sumi-600">
                  {new Date(e.at).toLocaleDateString(language === "en" ? "en-US" : "mn-MN")} · {e.minutes} {t.minutes}
                </span>
                <span className="ml-auto text-caption text-sumi-600">
                  {e.sections.map((s) => `${s.name.slice(0, 6)} ${Math.round((s.score / Math.max(1, s.max)) * 100)}%`).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {meta && (
        <Card>
          <SectionTitle jp="試験時間" title={t.timingTitle} />
          <div className="space-y-2 text-small">
            {meta.minutes.map((m, i) => (
              <div key={i} className="flex flex-wrap items-center gap-3">
                <span className="w-32 shrink-0 font-bold text-sumi-600">{language === "en" ? (meta.minuteLabelsEn?.[i] ?? meta.minuteLabels[i]) : meta.minuteLabels[i]}</span>
                <span className="font-mono font-bold tabnum">{m} {t.minutes}</span>
                <span className="text-caption text-sumi-600">{t.officialNote}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-caption leading-relaxed text-sumi-600">{t.timingFoot}</p>
        </Card>
      )}
        </>
      )}

      {loading && <Spinner label={t.genQ} lang={language} />}
    </div>
  );
}
