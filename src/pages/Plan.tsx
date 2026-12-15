import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { loadFullData, loadListeningLibrary, CURRICULUM, READING } from "../lib/data";
import type { Level } from "../lib/types";
import { LEVELS } from "../lib/types";
import { LEVEL_LABEL, todayKey } from "../lib/text";
import { LEVEL_META } from "../data/levels";
import {
  DEFAULT_PLAN_DAYS,
  clampPlanDays,
  completedPlanDays,
  currentPlanDay,
  dailyQuota,
  estimateMinutes,
  paceOf,
  planCatchUp,
  planCoverage,
  planDailyLoad,
  planMission,
  planSchedule,
  rebaselinePlanDays,
  scaleQuota,
  suggestPlanDays,
  todayFromActivity,
  zeroQuota,
  type PlanContent,
  type PlanIds,
} from "../lib/plan";
import { Bar, Button, Card, Chip, LevelBadge, ProgressRow, SectionTitle, Select, Spinner } from "../components/ui";
import { PaceSwitch } from "../components/PaceSwitch";
import { FocusBadge } from "../components/FocusBadge";
import { ui } from "../lib/i18n";
import { buildTodayTasks, readSkipped, reviewProgress, skippedCount } from "../lib/today";
import { dueCards } from "../lib/srs";

interface PlanData {
  content: PlanContent;
  ids: PlanIds;
  /** Phase 3-ийн бодит TTS сан — gate төлөвийг тусдаа харуулна. */
  listen: { total: number; verified: number; demo: number };
}

export default function Plan() {
  const { doc, uid, actions, today } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const cur = doc.curriculum;
  const [level, setLevel] = useState<Level>(cur?.level ?? doc.profile.target);
  const [days, setDays] = useState(() => clampPlanDays(cur?.days ?? DEFAULT_PLAN_DAYS));
  const [goal, setGoal] = useState(doc.profile.dailyGoal);
  const [data, setData] = useState<PlanData | null>(null);

  /* Контентын хэмжээ ба ID-ууд — зөвхөн сонгосон түвшинээс.
     Сонсгол нь Phase 3-ийн TTS сангаас ирнэ (`content/listening.json` хоосон). */
  useEffect(() => {
    let alive = true;
    Promise.all([
      loadFullData(),
      loadListeningLibrary().catch(() => null),
    ]).then(([d, lib]) => {
      if (!alive) return;
      const passages = READING.filter((r) => r.level === level);
      const lessons = (lib?.lessons ?? []).filter((l) => l.level === level);
      /* Gate NO үед зөвхөн ЗАГВАР хичээлүүд байна — тэдгээрийг өдрийн
         квотод оруулахгүй (хүний хяналт хүлээж байгаа контент), зөвхөн
         боломжтой гэдгийг тодорхой мэдэгдэнэ. */
      const verifiedLessons = lessons.filter((l) => l.reviewStatus === "verified");
      setData({
        content: {
          vocab: d.vocabByLevel[level].length,
          kanji: d.kanjiByLevel[level].length,
          grammar: d.grammarByLevel[level].length,
          reading: passages.length,
          listening: verifiedLessons.length,
        },
        ids: {
          vocab: d.vocabByLevel[level].map((v) => v.id),
          kanji: d.kanjiByLevel[level].map((k) => k.k),
          grammar: d.grammarByLevel[level].map((g) => g.id),
          reading: passages.map((p) => p.id),
          listening: verifiedLessons.map((l) => l.id),
        },
        listen: { total: lessons.length, verified: verifiedLessons.length, demo: lessons.length - verifiedLessons.length },
      });
    });
    return () => { alive = false; };
  }, [level]);

  const meta = LEVEL_META[level];
  const activeDays = cur ? clampPlanDays(cur.days) : 0;
  const previewDays = clampPlanDays(days);
  /* Өдрийн хэмжээ нь Home/Sidebar-тай ижил ЭХ СУРВАЛЖ — `profile.dailyGoal`. */
  const pace = paceOf(doc.profile.dailyGoal);

  /* Шалгалтын огноо байвал түүн рүү, эс бөгөөс цаг + ALP-ийн тооцоогоор санал болгоно. */
  const examDays = useMemo(() => {
    const at = doc.profile.examDate ? new Date(doc.profile.examDate).getTime() : Number.NaN;
    return Number.isFinite(at) ? Math.ceil((at - Date.now()) / 86_400_000) : 0;
  }, [doc.profile.examDate]);

  useEffect(() => {
    if (!cur) setDays(examDays > 0 ? clampPlanDays(examDays) : suggestPlanDays(goal, meta.hours));
  }, [level, goal, cur, meta.hours, examDays]);

  const activeQuota = useMemo(
    () => (data && cur ? planDailyLoad(data.content, activeDays, doc.profile.dailyGoal).quota : null),
    [data, cur, activeDays, doc.profile.dailyGoal],
  );
  const previewQuota = useMemo(() => (data ? dailyQuota(data.content, previewDays) : null), [data, previewDays]);
  const coverage = useMemo(() => (data ? planCoverage(doc, data.ids) : zeroQuota()), [doc, data]);
  const day = cur ? currentPlanDay(cur.startedAt, activeDays) : 0;
  const doneDays = activeQuota ? Math.min(activeDays, completedPlanDays(coverage, activeQuota)) : 0;
  const writingToday = useMemo(
    () => Object.values(doc.writing).filter((w) => todayKey(new Date(w.at)) === todayKey()).length,
    [doc.writing],
  );
  /* Хойшлуулсан даалгавар — Today-той ижил бодит даалгаврын жагсаалтаас. */
  const done = useMemo(() => todayFromActivity(today, writingToday, cur?.level), [today, writingToday, cur?.level]);
  const mission = useMemo(
    () => (cur && data && activeQuota
      ? planMission({ quota: activeQuota, content: data.content, coverage, done, level: cur.level, scale: pace.scale })
      : []),
    [cur, data, activeQuota, coverage, done, pace.scale],
  );
  const skippedToday = useMemo(() => (cur
    ? skippedCount(buildTodayTasks({
      mission,
      level: cur.level,
      due: dueCards(doc.srs).length,
      reviews: today.reviews,
      newCards: today.newCards,
      started: [],
      skipped: readSkipped(localStorage, todayKey(), uid),
      reviewCap: pace.reviewCap,
    }))
    : 0), [cur, mission, doc.srs, today.reviews, today.newCards, uid, pace.reviewCap]);
  /* Хуваарь нь өнөөдрийн ажилтай ижил scale-тай — 15/30/60 мин солиход
     «Ойрын өдрүүд» ч хамт өөрчлөгдөнө. */
  const scheduleQuota = useMemo(
    () => (activeQuota ? scaleQuota(activeQuota, pace.scale) : null),
    [activeQuota, pace.scale],
  );
  const schedule = useMemo(
    () => (cur && data && scheduleQuota ? planSchedule({ quota: scheduleQuota, content: data.content, coverage, day, days: activeDays }) : []),
    [cur, data, scheduleQuota, coverage, day, activeDays],
  );

  /* Гүйцэлтийн бодит үнэлгээ — «200% нэмэгдүүлж гүйцнэ» гэж худлаа амлахгүй. */
  const verdict = cur ? planCatchUp({ day, doneDays, days: activeDays }) : null;
  const finalDay = !!cur && day >= activeDays;
  const rebaselineDays = cur ? rebaselinePlanDays(activeDays, doneDays) : activeDays;

  /* SRS давталт — Today/Home-той ижил `reviewProgress` (preset cap-тай). */
  const review = reviewProgress(
    { reviews: today.reviews, newCards: today.newCards },
    dueCards(doc.srs).length,
    pace.reviewCap,
  );

  const previewMinutes = previewQuota ? estimateMinutes(previewQuota) : 0;
  const planMeta = cur ? CURRICULUM[cur.level] : undefined;
  const labels: Record<string, string> = {
    vocab: t.vocab, kanji: t.kanji, grammar: t.grammar, reading: t.reading, listening: t.listening,
  };
  const icons: Record<string, string> = { vocab: "語", kanji: "漢", grammar: "文", reading: "読", listening: "聴" };
  const contentByType: { id: keyof PlanContent; label: string; tone: "shu" | "ai" | "murasaki" | "matcha" | "kin" }[] = [
    { id: "vocab", label: t.vocab, tone: "shu" },
    { id: "kanji", label: t.kanji, tone: "ai" },
    { id: "grammar", label: t.grammar, tone: "murasaki" },
    { id: "reading", label: t.reading, tone: "matcha" },
    { id: "listening", label: t.listening, tone: "kin" },
  ];

  const todayRows = [
    ...mission.map((m) => ({
      id: m.id as string,
      label: labels[m.id],
      icon: icons[m.id],
      to: m.to,
      target: m.target,
      done: m.done,
      demo: m.id === "listening" && (data?.listen.demo ?? 0) > 0,
    })),
    ...(cur && review.target > 0
      ? [{ id: "review", label: t.todayReview, icon: "復", to: `review?level=${cur.level}`, target: review.target, done: review.done, demo: false }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.termPlan}</h1>
          <p className="mt-1.5 text-body-sm text-sumi-600">{t.planHeroSub}</p>
          <FocusBadge level={level} className="mt-4" />
        </div>
      </div>

      {cur ? (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <Chip tone="shu">{t.activePlan}</Chip>
              <h2 className="mt-2.5 text-heading font-extrabold">{t.planDaysN(cur.level, activeDays)}</h2>
              <p className="mt-1 text-small text-sumi-600">
                {t.startedAt} {todayKey(new Date(cur.startedAt))} · {t.daysDone(doneDays, activeDays)}
              </p>
              {(language === "en" ? planMeta?.summaryEn ?? planMeta?.summary : planMeta?.summary) && (
                <p className="mt-1.5 max-w-2xl text-small text-sumi-600">
                  {language === "en" ? planMeta?.summaryEn ?? planMeta?.summary : planMeta?.summary}
                </p>
              )}
            </div>
            {/* Үндсэн хоёр үйлдэл тод; устгах/дахин эхлүүлэх нь салангид «⋯» цэсэнд. */}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => navigate("today")}>{t.todayOpenFlow}</Button>
              {skippedToday > 0 && (
                <a href={href("today")}>
                  <Chip tone="shu">{t.todaySkippedCount(skippedToday)}</Chip>
                </a>
              )}
              <Button variant="outline" size="sm" onClick={() => navigate(`mock?level=${cur.level}`)}>{t.mockExamBtn}</Button>
              <details className="relative shrink-0">
                <summary
                  aria-label={t.planMore}
                  title={t.planMore}
                  className="inline-flex min-h-11 cursor-pointer list-none items-center justify-center rounded-xl border border-sumi-900/10 bg-white/60 px-3 text-small font-bold leading-none text-sumi-600 transition hover:border-sumi-900/25 hover:text-sumi-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-shu-500/40 sm:min-h-0 sm:py-2 [&::-webkit-details-marker]:hidden"
                >
                  ⋯
                </summary>
                <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-sumi-900/10 bg-white p-1.5 shadow-card">
                  <button
                    type="button"
                    onClick={(e) => {
                      (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
                      if (confirm(t.deletePlanQ)) actions.startCurriculum(cur.level, activeDays);
                    }}
                    className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-small font-bold text-sumi-600 transition hover:bg-sumi-900/[0.04] hover:text-sumi-900"
                  >
                    {t.restartPlan}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
                      if (confirm(t.deletePlanQ)) actions.cancelCurriculum();
                    }}
                    className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-small font-bold text-shu-600 transition hover:bg-shu-50"
                  >
                    {t.planDelete}
                  </button>
                </div>
              </details>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <div className="card-flat px-4 py-3">
              <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{t.currentDayRow}</p>
              <p className="mt-1 font-mono text-lead font-extrabold tabnum leading-none">{day}</p>
            </div>
            <div className="card-flat px-4 py-3">
              <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{t.lagRow}</p>
              <p className={cn("mt-1 font-mono text-lead font-extrabold tabnum leading-none", (verdict?.lag ?? 0) > 0 && "text-shu-600")}>
                {(verdict?.lag ?? 0) > 0 ? `${verdict?.lag} ${t.days}` : "—"}
              </p>
            </div>
            <div className="card-flat col-span-2 px-4 py-3 sm:col-span-1">
              <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{t.adjustedTime}</p>
              <p className="mt-1 font-mono text-lead font-extrabold tabnum leading-none">{pace.minutes} {t.minutes}</p>
              <p className="mt-1 text-caption text-sumi-600">{t.paceSub(pace.minutes)}</p>
            </div>
          </div>

          {/* Хэмжээ солих нь Home/Sidebar/Plan-ийг нэгэн зэрэг шинэчилнэ. */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-caption font-bold text-sumi-600">{t.paceTitle}</span>
            <PaceSwitch value={pace.id} onChange={(m) => actions.patchProfile({ dailyGoal: m })} />
          </div>

          <Bar value={doneDays / Math.max(1, activeDays)} tone="shu" className="mt-5" height={8} />

          {verdict?.status === "catch-up" && (
            <div className="mt-6 rounded-xl border border-kin-200 bg-kin-50 px-4 py-3">
              <p className="text-small font-bold text-kin-700">{t.planCatchUp(verdict.lag, verdict.loadPct)}</p>
              <p className="mt-1 text-caption leading-relaxed text-sumi-600">{t.planCatchUpHint}</p>
              {pace.id !== "intense" && (
                <Button size="sm" variant="outline" className="mt-3" onClick={() => actions.patchProfile({ dailyGoal: 60 })}>
                  {t.planCatchUpAction}
                </Button>
              )}
            </div>
          )}

          {/* Сүүлийн өдөр / хугацаа дуусах анхааруулга — НЭГ баннер, хоёр үйлдэлтэй. */}
          {(finalDay || verdict?.status === "rebaseline") && (
            <div className={cn("mt-6 rounded-2xl border px-4 py-4",
              finalDay ? "border-matcha-200 bg-matcha-50/60" : "border-shu-200 bg-shu-50")}>
              <p className={cn("text-small font-extrabold", finalDay ? "text-matcha-700" : "text-shu-700")}>
                {finalDay ? t.planFinalTitle : t.planRebaselineTitle}
              </p>
              <p className="mt-1 text-small leading-relaxed text-sumi-700">
                {verdict?.lag ? t.planRebaselineBody(verdict.lag) : t.planFinalBody}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => actions.rebaselineCurriculum(rebaselineDays)}>
                  {t.planRebaselineBtn}
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`mock?level=${cur.level}`)}>
                  {t.mockExamBtn}
                </Button>
              </div>
            </div>
          )}

          <div className="mt-6">
            <SectionTitle jp="今日の仕事" title={t.planTodayTitle} sub={t.planAutoNote} />
            <div className="space-y-2">
              {todayRows.map((row) => {
                const pct = row.target > 0 ? Math.min(1, row.done / row.target) : 0;
                return (
                  <a
                    key={row.id}
                    href={href(row.to)}
                    className="group flex min-h-11 items-center gap-3 rounded-xl border border-sumi-900/8 bg-white/60 px-4 py-3 transition hover:border-shu-300 hover:bg-white focus-visible:border-shu-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-shu-500/40"
                  >
                    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg font-mincho text-body-sm font-bold",
                      pct >= 1 ? "bg-matcha-500 text-white" : "bg-sumi-900/6 text-sumi-600")}>
                      {pct >= 1 ? "✓" : row.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="block truncate text-small font-bold text-sumi-800">{row.label}</span>
                        {row.demo && <Chip tone="sumi">{t.planDemoChip}</Chip>}
                      </span>
                      <Bar value={pct} tone={pct >= 1 ? "matcha" : "shu"} className="mt-1.5" height={4} />
                    </span>
                    <span className="shrink-0 font-mono text-small font-bold tabnum text-sumi-600">
                      {row.done}/{row.target}
                    </span>
                    <span aria-hidden className="shrink-0 text-body-sm text-sumi-300 transition group-hover:translate-x-0.5 group-hover:text-shu-600">→</span>
                  </a>
                );
              })}
              {todayRows.length === 0 && (
                <p className="rounded-xl bg-matcha-50 px-4 py-3 text-small font-bold text-matcha-700">{t.planDoneForNow}</p>
              )}
              {data && data.listen.total === 0 && (
                <p className="px-1 text-caption text-sumi-600">{t.planNoListening}</p>
              )}
              {data && data.listen.total > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-caption text-sumi-600">
                  <span>
                    {data.listen.verified > 0
                      ? t.planVerifiedListening(data.listen.verified)
                      : t.planDemoListening(data.listen.demo)}
                  </span>
                  <a href={href(`listening?level=${cur.level}`)} className="font-bold text-ai-600 underline underline-offset-4">
                    {t.planListeningLink}
                  </a>
                </div>
              )}
            </div>
          </div>

          {!finalDay && (
            <div className="mt-6">
              <SectionTitle jp="今週の予定" title={t.upcomingDays} />
              <div className="space-y-2">
                {schedule.map((s) => (
                  <div key={s.day} className={cn("flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3",
                    s.done ? "border-matcha-200 bg-matcha-50/50" : s.current ? "border-shu-300 bg-shu-50/50" : "border-sumi-900/8 bg-white/60")}>
                    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg font-mono text-caption font-bold",
                      s.done ? "bg-matcha-500 text-white" : s.current ? "bg-shu-500 text-white" : "bg-sumi-900/6 text-sumi-600")}>
                      {s.done ? "✓" : s.day}
                    </span>
                    <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-small text-sumi-600">
                      {s.target.vocab > 0 && <span>{t.dayVocab(s.target.vocab)}</span>}
                      {s.target.kanji > 0 && <span>{t.dayKanji(s.target.kanji)}</span>}
                      {s.target.grammar > 0 && <span>{t.dayGrammar(s.target.grammar)}</span>}
                      {s.target.reading > 0 && <span>{t.dayReading(s.target.reading)}</span>}
                      {s.target.listening > 0 && <span>{t.dayListening(s.target.listening)}</span>}
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      {s.current && !s.done && <Chip tone="shu">{t.today}</Chip>}
                      {s.done && <Chip tone="matcha">{t.doneChip}</Chip>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      ) : (
        <Card>
          <SectionTitle jp="計画を作る" title={t.newPlanTitle} sub={t.newPlanSub} />

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-small font-bold text-sumi-700">{t.targetLevelLabel}</p>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {LEVELS.map((l) => (
                  <button key={l} onClick={() => setLevel(l)}
                    className={cn("rounded-xl border py-2.5 text-center transition",
                      level === l ? "border-shu-500 bg-shu-50 text-shu-700" : "border-sumi-900/10 bg-white/70 text-sumi-700 hover:border-sumi-900/25")}>
                    <span className="block font-mono text-body-sm font-extrabold">{l}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-caption text-sumi-600">{LEVEL_LABEL[language][level]} · {(language === "en" ? meta.descEn : meta.desc).slice(0, 60)}…</p>
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="text-small font-bold text-sumi-700">{t.daysLabel(days, Math.round(days / 30))}</span>
                <input type="range" min={14} max={365} step={7} value={days} onChange={(e) => setDays(clampPlanDays(Number(e.target.value)))} className="mt-2 w-full" />
              </label>
              <label className="block">
                <span className="text-small font-bold text-sumi-700">{t.freeTimeLabel(goal)}</span>
                <input type="range" min={15} max={180} step={15} value={goal} onChange={(e) => setGoal(Number(e.target.value))} className="mt-2 w-full" />
              </label>
            </div>
          </div>

          {!data && <Spinner label={t.calcContent} lang={language} />}

          {data && previewQuota && (
            <div className="mt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-small font-extrabold">{t.dailyPlanTitle}</p>
                <p className="font-mono text-caption font-bold text-sumi-600">{t.planMinutes(previewMinutes)}</p>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {contentByType.filter((c) => data.content[c.id] > 0).map((c) => (
                  <div key={c.id} className="card-flat px-4 py-3">
                    <ProgressRow label={c.label} value={previewQuota[c.id]} max={Math.max(previewQuota[c.id], 1)} tone={c.tone} hint={t.totalHint(data.content[c.id])} />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-caption text-sumi-600">{t.planDerived}</p>
              {data.listen.total === 0 && <p className="mt-1 text-caption text-sumi-600">{t.planNoListening}</p>}
              {data.listen.total > 0 && (
                <p className="mt-1 text-caption text-sumi-600">
                  {data.listen.verified > 0 ? t.planVerifiedListening(data.listen.verified) : t.planDemoListening(data.listen.demo)}
                </p>
              )}
            </div>
          )}

          <div className="mt-6 rounded-2xl border border-sumi-900/10 bg-white/60 p-4">
            <p className="text-small font-extrabold">{t.estTimeTitle}</p>
            <p className="mt-1 text-small text-sumi-600">
              {t.estTimeBody(language === "en" ? meta.nameEn : meta.name, meta.hours[0], meta.hours[1], goal, Math.ceil((meta.hours[0] * 60) / Math.max(15, goal)), Math.ceil((meta.hours[1] * 60) / Math.max(15, goal)), days, days < Math.ceil((meta.hours[0] * 60) / Math.max(15, goal)) ? t.lessWord : t.moreWord)}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="lg" disabled={!data} onClick={() => {
              actions.patchProfile({ target: level, dailyGoal: goal });
              actions.startCurriculum(level, days);
              navigate("home");
            }}>
              {t.startPlanBtn}
            </Button>
            <Button variant="outline" size="lg" onClick={() => navigate(`mock?level=${level}`)}>{t.placementFirst}</Button>
          </div>
        </Card>
      )}

      <Card>
        <SectionTitle jp="目標" title={t.reqTitle} />
        <div className="grid gap-3 sm:grid-cols-5">
          {LEVELS.map((l) => {
            const m = LEVEL_META[l];
            /* Идэвхтэй төлөвлөгөөний түвшин — шинээр сонгосон түвшин биш. */
            const active = !!cur && l === cur.level;
            return (
              <div key={l} className={cn("card-flat p-4", active && "border-shu-500 ring-2 ring-shu-500/20 bg-shu-50/40")}>
                <div className="flex items-center justify-between gap-1">
                  <LevelBadge level={l} size="sm" />
                  <span className="text-caption text-sumi-600">{t.hoursN(m.hours[0])}</span>
                </div>
                <p className="mt-2.5 text-caption font-bold text-sumi-700">{t.kanjiN(m.kanji)}</p>
                <p className="text-caption font-bold text-sumi-700">{t.wordsN(m.vocab.toLocaleString())}</p>
                <p className="mt-2 text-caption leading-snug text-sumi-600">{language === "en" ? m.nameEn : m.name}</p>
                {active && <Chip tone="shu" className="mt-2">{t.activeChip}</Chip>}
              </div>
            );
          })}
        </div>
        <p className="mt-4 rounded-xl bg-sumi-900/[0.04] px-3.5 py-3 text-caption leading-relaxed text-sumi-600">
          {t.reqFoot}
        </p>
      </Card>

      <Card>
        <SectionTitle jp="試験日" title={t.examDateRow}
          sub={doc.profile.examDate ? t.untilDays(todayKey(new Date(doc.profile.examDate)), Math.max(0, Math.ceil((new Date(doc.profile.examDate).getTime() - Date.now()) / 86400000))) : t.noDate} />
        <Select value={doc.profile.target} onChange={(v) => actions.patchProfile({ target: v })}
          options={LEVELS.map((l) => ({ id: l, label: `${l} — ${LEVEL_LABEL[language][l]}` }))} />
        <p className="mt-3 text-caption text-sumi-600">
          {t.setDateIn}{" "}<a href={href("account")} className="font-bold text-ai-600 underline underline-offset-4">{t.accountSettingsLink}</a>{t.setDateInPost}
          {" "}{t.todayLabel} {todayKey()}
        </p>
      </Card>
    </div>
  );
}
