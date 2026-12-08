import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { loadFullData, loadListeningLibrary, CURRICULUM, READING } from "../lib/data";
import type { TtsLesson } from "../lib/ttsLesson";
import type { DataMeta, Level } from "../lib/types";
import { LEVEL_JP, LEVEL_LABEL, needsReading, todayKey, dayOffset } from "../lib/text";
import { dueCards, memoryStats, reviewHistory, type Card as SrsCard } from "../lib/srs";
import { weakKinds } from "../lib/stats";
import { quizModeLabel } from "../lib/study";
import {
  PACE_PRESETS, completedPlanDays, currentPlanDay, dailyQuota, estimateMinutes, paceOf, planCoverage, planLag,
  planMission, todayFromActivity, type PaceId, type PlanContent, type PlanIds,
} from "../lib/plan";
import { buildTodayTasks, dailyGoalProgress, missionTotals, readSkipped, reviewProgress, skippedCount } from "../lib/today";
import { Bar, Button, Card, Chip, Furigana, LevelBadge, Ring, SectionTitle, SpeakButton, Spinner, Stat } from "../components/ui";
import { GuestBackupBanner } from "../components/GuestBackupBanner";
import { ui, type Language } from "../lib/i18n";

export default function Home() {
  const { doc, uid, today, streak, nextAchievement, actions } = useStore();
  const language: Language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [data, setData] = useState<DataMeta | null>(null);
  const [lessons, setLessons] = useState<TtsLesson[]>([]);
  const [planData, setPlanData] = useState<{ content: PlanContent; ids: PlanIds } | null>(null);
  const level: Level = doc.profile.current === "zero" ? doc.profile.target : doc.profile.current;
  /* Төлөвлөгөөний тоо нь планы түвшнээр байх ёстой — профайлын түвшин өөр байж болно. */
  const planLevel: Level = doc.curriculum?.level ?? level;

  useEffect(() => {
    loadFullData().then((d) => {
      setData(d.meta);
      const passages = READING.filter((r) => r.level === planLevel);
      const planLessons = lessons.filter((l) => l.level === planLevel);
      setPlanData({
        content: {
          vocab: d.vocabByLevel[planLevel].length,
          kanji: d.kanjiByLevel[planLevel].length,
          grammar: d.grammarByLevel[planLevel].length,
          reading: passages.length,
          listening: planLessons.length,
        },
        ids: {
          vocab: d.vocabByLevel[planLevel].map((v) => v.id),
          kanji: d.kanjiByLevel[planLevel].map((k) => k.k),
          grammar: d.grammarByLevel[planLevel].map((g) => g.id),
          reading: passages.map((p) => p.id),
          listening: planLessons.map((l) => l.id),
        },
      });
    });
  }, [level, planLevel, lessons]);

  /* TTS сонсголын сан — Phase 2 gate-тэй JSON (байхгүй бол listening даалгавар гарахгүй). */
  useEffect(() => {
    loadListeningLibrary()
      .then((lib) => setLessons(lib.lessons))
      .catch(() => setLessons([]));
  }, []);

  const due = useMemo(() => dueCards(doc.srs), [doc.srs]);
  const mem = useMemo(() => memoryStats(doc.srs), [doc.srs]);
  const history = useMemo(() => reviewHistory(doc.srs, 35), [doc.srs]);

  /* ── өнөөдрийн даалгавар ── */
  const goal = doc.profile.dailyGoal;
  /* Өдрийн хэмжээ — минут + квотын scale + давталтын хязгаарын нэг эх сурвалж. */
  const pace = paceOf(goal);
  const paceLabel = { light: t.paceLight, steady: t.paceSteady, intense: t.paceIntense }[pace.id];
  const plan = doc.curriculum;
  const writingToday = useMemo(
    () => Object.values(doc.writing).filter((w) => todayKey(new Date(w.at)) === todayKey()).length,
    [doc.writing],
  );
  const planItems = useMemo(() => (plan && planData
    ? planMission({
      quota: dailyQuota(planData.content, plan.days),
      content: planData.content,
      coverage: planCoverage(doc, planData.ids),
      done: todayFromActivity(today, writingToday, plan.level),
      level: plan.level,
      scale: pace.scale,
    })
    : []), [plan, planData, doc, today, writingToday, pace.scale]);
  const mission = useMemo<MissionItem[]>(() => {
    const scale = pace.scale;
    /* Шинэ картын үнэлгээг давталтаас хасна — давхар тооцохгүй.
       Зорилго нь БОДИТ хугацаа хэтэрсэн карт (preset-ийн хязгаараар) —
       1 карт хэтэрсэн бол «0/1», 40 байвал «0/15». Хиймэл доод хязгааргүй. */
    const rp = reviewProgress({ reviews: today.reviews, newCards: today.newCards }, due.length, pace.reviewCap);
    const review: MissionItem | null = rp.target > 0 ? {
      id: "review", icon: "復", label: t.reviewN, jp: "復習",
      target: rp.target, unit: t.cardUnit,
      done: rp.done, to: "review", urgent: due.length,
    } : null;

    /* Төлөвлөгөөтэй бол өдрийн даалгавар нь тухайн түвшний бодит контентоос бодогдоно. */
    if (plan && planData) {
      const icon: Record<string, string> = { vocab: "語", kanji: "漢", grammar: "文", reading: "読", listening: "聴" };
      const label: Record<string, string> = { vocab: t.wordSg, kanji: t.kanji, grammar: t.grammar, reading: t.reading, listening: t.listening };
      const jp: Record<string, string> = { vocab: "単語", kanji: "漢字", grammar: "文法", reading: "読解", listening: "聴解" };
      return [
        ...planItems.map((it) => ({ id: it.id, icon: icon[it.id], label: label[it.id], jp: jp[it.id], target: it.target, unit: "", done: it.done, to: `today?focus=${it.id}` })),
        ...(review ? [review] : []),
      ];
    }

    const hasListening = lessons.length > 0;
    return [
      { id: "vocab", icon: "語", label: t.wordSg, jp: "単語", target: Math.max(3, Math.round(20 * scale)), unit: t.wordSg.toLowerCase(), done: today.newCards, to: `vocab?level=${level}&tab=learn` },
      ...(review ? [review] : []),
      { id: "kanji", icon: "漢", label: t.kanji, jp: "漢字", target: Math.max(2, Math.round(10 * scale)), unit: t.kanji.toLowerCase(), done: writingToday, to: `kanji?level=${level}` },
      { id: "grammar", icon: "文", label: t.grammar, jp: "文法", target: Math.max(2, Math.round(4 * scale)), unit: t.grammar.toLowerCase(), done: today.grammar, to: `grammar?level=${level}` },
      { id: "reading", icon: "読", label: t.reading, jp: "読解", target: 1, unit: t.lessonUnit, done: today.reading, to: `reading?level=${level}` },
      ...(hasListening
        ? [{ id: "listening", icon: "聴", label: t.listening, jp: "聴解", target: 1, unit: t.lessonUnit, done: today.listening, to: `listening?level=${level}` }]
        : []),
    ];
  }, [goal, today, due.length, doc, level, language, writingToday, plan, planData, planItems, t, pace.scale, pace.reviewCap]);

  /* Нэг эх сурвалж: sidebar болон энэ хуудас ижил тоог харуулна. */
  const goalProgress = dailyGoalProgress(today, goal);
  const totals = missionTotals(mission);
  const missionTotal = totals.target;
  const missionDone = totals.done;
  const estimated = Math.max(8, Math.round(goal * (1 - missionDone / Math.max(1, missionTotal))));
  /* Нэг л үндсэн CTA: хугацаа хэтэрсэн давталт → дараагийн дуусаагүй даалгавар. */
  const primaryTo = due.length
    ? "review"
    : (planItems.find((it) => it.done < it.target)?.to
      ?? mission.find((m) => m.done < m.target)?.to
      ?? "today");

  /* ── сул тал — Quiz/Progress-той ижил нэг тооцоо ── */
  const weak = useMemo(() => weakKinds(doc.quizzes, { limit: 3 }), [doc.quizzes]);

  const heat = useMemo(() => {
    // 20 долоо хоног × 7 өдөр
    const cells: { key: string; xp: number }[] = [];
    const today0 = todayKey();
    for (let i = 139; i >= 0; i--) {
      const k = dayOffset(today0, -i);
      cells.push({ key: k, xp: doc.activity[k]?.xp ?? 0 });
    }
    return cells;
  }, [doc.activity]);

  const resume = useMemo(() => {
    const recent = Object.entries(doc.srs)
      .filter(([, c]) => c.last > 0)
      .sort((a, b) => b[1].last - a[1].last)[0];
    if (!recent) return null;
    return { id: recent[0], card: recent[1] as SrsCard };
  }, [doc.srs]);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 5) return t.greetNight;
    if (h < 12) return t.greetMorning;
    if (h < 18) return t.greetDay;
    return t.greetEvening;
  })();

  const nextLesson = useMemo(() => {
    const l = lessons.filter((x) => x.level === level && !doc.listeningDone.includes(x.id));
    return l[Math.floor(Math.random() * Math.max(1, l.length))] ?? lessons[0];
  }, [lessons, level, doc.listeningDone]);

  const nextReading = useMemo(() => {
    const r = READING.filter((x) => x.level === level && !doc.readingDone.includes(x.id));
    return r[Math.floor(Math.random() * Math.max(1, r.length))] ?? READING[0];
  }, [level, doc.readingDone]);

  const cur = doc.curriculum;
  const curPlan = cur ? CURRICULUM[cur.level] : null;
  const curDay = cur ? currentPlanDay(cur.startedAt, cur.days) : 0;
  const curQuota = cur && planData ? dailyQuota(planData.content, cur.days) : null;
  const curCoverage = cur && planData ? planCoverage(doc, planData.ids) : null;
  const curDone = cur && curQuota && curCoverage ? Math.min(cur.days, completedPlanDays(curCoverage, curQuota)) : 0;
  const behind = cur ? planLag(curDay, curDone) : 0;
  const curMinutes = curQuota ? estimateMinutes(curQuota) : 0;
  /* Хойшлуулсан даалгавар — Today-той ижил бодит даалгаврын жагсаалтаас. */
  const skippedToday = useMemo(() => (plan && planData
    ? skippedCount(buildTodayTasks({
      mission: planItems,
      level: plan.level,
      due: due.length,
      reviews: today.reviews,
      newCards: today.newCards,
      started: [],
      skipped: readSkipped(localStorage, todayKey(), uid),
    }))
    : 0), [plan, planData, planItems, due.length, today.reviews, today.newCards, uid]);

  return (
    <div className="space-y-7">
      {/* ── толгой ── */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-jp text-caption tracking-[0.32em] text-shu-500">おかえりなさい</p>
          <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">
            {greeting}{doc.profile.name ? `, ${doc.profile.name}` : ""}
          </h1>
          {/* Цуваа ба түвшин/XP нь толгойн навч/хажуугийн нэг л газарт —
              энд давхардаж хэвлэхгүй. */}
          <p className="mt-1.5 text-small text-sumi-500">
            {LEVEL_LABEL[language][level]} ({level}) · {LEVEL_JP[level]}
          </p>
        </div>
      </div>

      {/* ── анхны зочин: нэвтрэлт, тохиргоогүйгээр шууд эхлэх ── */}
      {doc.xp === 0 && doc.activity && Object.keys(doc.activity).length === 0 && (
        <Card className="p-6">
          <p className="font-jp text-caption tracking-[0.28em] text-sumi-400">はじめよう</p>
          <h2 className="mt-0.5 text-subhead font-extrabold">{t.firstMinutes}</h2>
          <p className="mt-1.5 text-body-sm text-sumi-500">{t.noLoginNeeded}</p>
          {/* Хамгийн богино зам: тохиргоогүйгээр 3 жинхэнэ карт. */}
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button onClick={() => navigate(`vocab?level=${level}&tab=learn&quick=3`)}>{t.quickStart}</Button>
            <span className="text-caption text-sumi-500">{t.quickStartSub}</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { k: "語", t: t.q1, d: t.q1d, to: "quiz?mode=vocab-jp-mn&level=N5" },
              { k: "漢", t: t.q2, d: t.q2d, to: "write?level=N5" },
              { k: "測", t: t.q3, d: t.q3d, to: "placement" },
            ].map((o) => (
              <button
                key={o.to}
                onClick={() => navigate(o.to)}
                className="flex items-center gap-3 rounded-xl border border-sumi-900/10 bg-white/70 p-4 text-left transition hover:border-shu-400 hover:bg-white"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sumi-900 font-mincho text-reading font-bold text-washi-50">{o.k}</span>
                <span className="min-w-0">
                  <span className="block text-body-sm font-extrabold text-sumi-900">{o.t}</span>
                  <span className="block text-caption text-sumi-500">{o.d}</span>
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Зөвхөн бодит ахицтай зочинд — нэг мөр, саадгүй. */}
      <GuestBackupBanner />

      {/* ── өнөөдрийн эрхэм зорилго — хамгийн гол фокус ── */}
      <Card className="card-hero overflow-hidden p-0">
        {/* `[&>*]:min-w-0` — 320px дээр grid item-ийн min-content хэвтээ халихаас сэргийлнэ. */}
        <div className="grid gap-0 [&>*]:min-w-0 lg:grid-cols-[1fr_300px]">
          <div className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
              <div className="min-w-0">
                <p className="font-jp text-caption tracking-[0.28em] text-sumi-500">今日のミッション</p>
                <h2 className="mt-0.5 text-subhead font-extrabold">{t.missionTitle}</h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Chip tone={missionDone >= missionTotal ? "matcha" : "kin"}>
                    {missionDone >= missionTotal ? t.missionDone : t.missionLeft(estimated)}
                  </Chip>
                  {plan && (
                    <a href={href("today")} className="text-caption font-bold text-ai-600 underline underline-offset-4">{t.todayOpenFlow}</a>
                  )}
                  {plan && skippedToday > 0 && (
                    <a href={href("today")}>
                      <Chip tone="shu">{t.todaySkippedCount(skippedToday)}</Chip>
                    </a>
                  )}
                </div>
              </div>
              <PaceSwitch value={pace.id} onChange={(minutes) => actions.patchProfile({ dailyGoal: minutes })} />
            </div>

            {/* Нэг л үндсэн үйлдэл — толгойн навчийг бөглөхгүйгээр. */}
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button
                size="md"
                className="w-full whitespace-nowrap sm:w-auto"
                onClick={() => navigate(primaryTo)}
              >
                {due.length ? t.reviewNBtn(due.length) : `▶ ${t.nextStepBtn}`}
              </Button>
              <span className="text-caption text-sumi-500 tabnum">{t.paceSub(goal)}</span>
            </div>

            <div className="mt-5 space-y-3.5">
              {mission.map((m) => {
                const pct = Math.min(1, m.done / m.target);
                return (
                  <a
                    key={m.id}
                    href={href(m.to)}
                    aria-label={`${m.label} — ${Math.min(m.done, m.target)}/${m.target}`}
                    className="group grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 gap-y-1.5 rounded-xl px-2 py-2 transition hover:bg-sumi-900/4 focus-visible:bg-sumi-900/4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-shu-500/40"
                  >
                    <span className={cn("grid h-8 w-8 place-items-center rounded-lg font-mincho text-body font-bold",
                      pct >= 1 ? "bg-matcha-500 text-white" : "bg-sumi-900/6 text-sumi-600")}>
                      {pct >= 1 ? "✓" : m.icon}
                    </span>
                    <span className="flex min-w-0 flex-wrap items-baseline gap-2">
                      <span className="text-body-sm font-bold text-sumi-800">{m.label}</span>
                      {m.urgent ? <Chip tone="shu">{t.overdueChip(m.urgent)}</Chip> : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-small font-bold tabnum text-sumi-500">
                        {Math.min(m.done, m.target)}/{m.target}
                      </span>
                      <span aria-hidden className="text-body-sm text-sumi-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-shu-500">→</span>
                    </span>
                    <Bar value={pct} tone={pct >= 1 ? "matcha" : "shu"} className="col-span-2 col-start-2" height={5} />
                  </a>
                );
              })}
            </div>
          </div>

          <div className="border-t border-sumi-900/8 bg-sumi-900 p-6 text-washi-50 lg:border-l lg:border-t-0">
            <p className="font-jp text-caption tracking-[0.28em] text-washi-400">進捗</p>
            <div className="mt-4 flex items-center gap-4">
              {/* Цагираг нь зорилгын минут — sidebar-тэй ЯГ ижил тоо (dailyGoalProgress). */}
              <Ring value={goalProgress.pct} size={88} stroke={7} tone="shu" track="rgba(255,255,255,0.1)">
                <div className="text-center">
                  {goalProgress.pct === 0 ? (
                    /* 0% гэж хуурай харуулахгүй — эхлэлийн тэмдэг. */
                    <p className="font-mincho text-subhead font-bold leading-none text-washi-300">始</p>
                  ) : (
                    <p className="font-mono text-subhead font-extrabold leading-none tabnum">
                      {Math.round(goalProgress.pct * 100)}%
                    </p>
                  )}
                </div>
              </Ring>
              <div className="min-w-0">
                <p className="text-small font-bold tabnum">{goalProgress.minutes}/{goalProgress.goal} {t.minutes}</p>
                <p className="mt-1 text-caption text-washi-400 tabnum">
                  {paceLabel} · {missionDone}/{missionTotal} {t.taskUnit}
                </p>
              </div>
            </div>
            {goalProgress.pct === 0 && (
              <p className="mt-4 rounded-lg bg-white/[0.06] px-3 py-2.5 text-caption leading-relaxed text-washi-300">
                {t.firstStepHint}
              </p>
            )}

            <div className="mt-5 space-y-2.5 border-t border-white/10 pt-4">
              {[
                { l: t.masteredStat, v: mem.mastered, tone: "matcha" },
                { l: t.dueStat, v: due.length, tone: "shu" },
                { l: t.learningStat, v: mem.learning, tone: "kin" },
              ].map((x) => (
                <div key={x.l} className="flex items-center justify-between text-small">
                  <span className="text-washi-300">{x.l}</span>
                  <span className="font-mono font-bold tabnum text-washi-50">{x.v.toLocaleString()}</span>
                </div>
              ))}
            </div>

            {nextAchievement && (
              <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.05] p-3.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-kin-500 font-mincho text-body font-bold text-white">{nextAchievement.icon}</span>
                  <div className="min-w-0">
                    <p className="truncate text-small font-bold">{nextAchievement.title}</p>
                    <p className="truncate text-caption text-washi-400">{nextAchievement.desc}</p>
                  </div>
                </div>
                <Bar value={nextAchievement.pct} tone="kin" className="mt-2.5" height={4} />
                {/* 7 өдрийн цувааны карт — долоон цэгээр одоогийн ахиц. */}
                {nextAchievement.id.startsWith("streak") && (
                  <div className="mt-2 flex items-center gap-1" aria-label={t.streakMini(streak)}>
                    {Array.from({ length: 7 }, (_, i) => (
                      <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < Math.min(7, streak) ? "bg-matcha-400" : "bg-white/15")} />
                    ))}
                    <span className="ml-1 shrink-0 font-mono text-caption font-bold tabnum text-washi-300">{t.streakMini(streak)}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* ── үргэлжлүүлэх ── */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionTitle
            jp="続きから"
            title={t.continueTitle}
            right={<a href={href("review")} className="text-small font-bold text-ai-600 underline underline-offset-4">{t.srsLink}</a>}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {resume && <ResumeCard id={resume.id} />}
            {nextReading && (
              <TaskCard
                to={`reading/${nextReading.id}`}
                k="読"
                tone="ai"
                title={nextReading.titleJp}
                sub={`${nextReading.title} · ${nextReading.minutes} ${t.minutes}`}
                badge={nextReading.level}
              />
            )}
            {nextLesson && (
              <TaskCard
                to={`listening/${nextLesson.id}`}
                k="聴"
                tone="murasaki"
                title={nextLesson.titleMn}
                sub={`TTS · ${Math.max(1, Math.ceil(nextLesson.durationSec / 60))} ${t.minutes}`}
                badge={nextLesson.level}
              />
            )}
            <TaskCard
              to="write"
              k="筆"
              tone="shu"
              title={t.writeTask}
              sub={t.writeTaskSub(Object.keys(doc.writing).length)}
            />
          </div>
        </Card>

        <Card className="card-quiet">
          <SectionTitle jp="分析" title={t.styleTitle} />
          {/* Давталт бүртгэгдээгүй үед 0% гэж хуурай харуулахгүй — шалтгаан
              болон хэрхэн идэвхжүүлэхийг нэг тайлбартайгаар харуулна. */}
          {/* 10-аас цөөн давталттай, гурван үзүүлэлт бүгд 0% бол хуурай баар биш —
              хэзээ нээгдэхийг харуулсан урамшуулалт хоосон төлөв. */}
          {mem.reviews < 10 && mem.retention === 0 && mem.accuracy === 0 && mem.confidence === 0 ? (
            <div className="rounded-2xl border border-dashed border-sumi-900/15 bg-sumi-900/[0.02] p-4">
              <p className="text-small font-extrabold text-sumi-800">{t.insightLockTitle}</p>
              <p className="mt-1.5 text-caption leading-relaxed text-sumi-500">
                {mem.reviews === 0 ? t.memoryEmptyBody : t.insightLockBody(mem.reviews)}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <div className="flex flex-1 gap-1" aria-hidden>
                  {Array.from({ length: 10 }, (_, i) => (
                    <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < Math.min(10, mem.reviews) ? "bg-murasaki-400" : "bg-sumi-900/10")} />
                  ))}
                </div>
                <span className="shrink-0 font-mono text-caption font-bold tabnum text-sumi-500">{Math.min(10, mem.reviews)}/10</span>
              </div>
              <Button
                size="sm"
                className="mt-3"
                onClick={() => navigate(due.length ? "review" : `vocab?level=${level}&tab=learn`)}
              >
                {t.memoryEmptyCta}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-small font-bold text-sumi-700">{t.memoryStability}</span>
                  <span className="font-mono text-small font-bold tabnum text-sumi-500">{Math.round(mem.retention * 100)}%</span>
                </div>
                <Bar value={mem.retention} tone="ai" className="mt-2" />
                <p className="mt-1.5 text-caption text-sumi-500">{t.memoryStabilitySub}</p>
              </div>
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-small font-bold text-sumi-700">{t.reviewAccuracy}</span>
                  <span className="font-mono text-small font-bold tabnum text-sumi-500">{Math.round(mem.accuracy * 100)}%</span>
                </div>
                <Bar value={mem.accuracy} tone="matcha" className="mt-2" />
                <p className="mt-1.5 text-caption text-sumi-500">{t.reviewAccuracySub}</p>
              </div>
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-small font-bold text-sumi-700">{t.confidenceRow}</span>
                  <span className="font-mono text-small font-bold tabnum text-sumi-500">{Math.round(mem.confidence * 100)}%</span>
                </div>
                <Bar value={mem.confidence} tone="murasaki" className="mt-2" />
                <p className="mt-1.5 text-caption text-sumi-500">{t.confidenceSub}</p>
              </div>
            </div>
          )}
          {mem.reviews > 0 && (
            <p className="mt-4 border-t border-sumi-900/8 pt-3 text-caption leading-relaxed text-sumi-500">
              {due.length > 0 ? t.dueWarn(due.length) : t.noDue}
            </p>
          )}
        </Card>
      </div>

      {/* ── алдааны дэвтэр — буруу/эргэлзсэн хариултаа шууд давтах орц ── */}
      <Card className="card-quiet">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-shu-50 font-mincho text-reading font-bold text-shu-600">誤</span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-body-sm font-extrabold text-sumi-900">
                {t.mistakesTitle}
                {doc.mistakes.length > 0 && <Chip tone="shu">{t.recordsN(doc.mistakes.length)}</Chip>}
              </p>
              <p className="mt-1 text-caption leading-relaxed text-sumi-500">
                {doc.mistakes.length > 0 ? t.mistakesHomeSub(doc.mistakes.length) : t.emptyMistakesSub}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {doc.mistakes.length > 0 ? (
              <>
                <Button size="sm" onClick={() => navigate("quiz?mode=mistakes")}>{t.drillMistakes}</Button>
                <Button size="sm" variant="outline" onClick={() => navigate("mistakes")}>{t.mistakesOpenList}</Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => navigate("quiz")}>{t.startDrill}</Button>
            )}
            {weak.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => navigate("quiz?mode=weak")}>{t.weakDrillCta}</Button>
            )}
          </div>
        </div>
      </Card>

      {/* ── сул тал ба хүчтэй тал ── */}
      {weak.length > 0 && (
        <Card className="card-quiet">
          <SectionTitle
            jp="弱点"
            title={t.weakTitle}
            sub={t.weakSub}
            right={<a href={href("progress")} className="text-small font-bold text-ai-600 underline underline-offset-4">{t.detailsLink}</a>}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            {weak.map((w) => (
              <div key={w.kind} className="card-flat p-4">
                <p className="truncate text-small font-bold text-sumi-800">{quizModeLabel(w.kind, language)}</p>
                <p className="mt-1.5 font-mono text-lead font-extrabold tabnum leading-none" style={{ color: w.accuracy < 0.5 ? "#c23f29" : w.accuracy < 0.7 ? "#b88a2d" : "#688c45" }}>
                  {Math.round(w.accuracy * 100)}%
                </p>
                <Bar value={w.accuracy} tone={w.accuracy < 0.5 ? "shu" : w.accuracy < 0.7 ? "kin" : "matcha"} className="mt-2.5" height={5} />
                <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => navigate("quiz?mode=weak")}>{t.drillBtn}</Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ── төлөвлөгөө ── */}
      {cur ? (
        <Card>
          <SectionTitle
            jp="学習計画"
            title={t.planTitle(cur.level, cur.days)}
            sub={curPlan?.summary ?? t.planDerived}
            right={<a href={href("plan")} className="text-small font-bold text-ai-600 underline underline-offset-4">{t.planLink}</a>}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label={t.today} value={t.dayN(curDay)} sub={`/ ${cur.days}`} icon="日" />
            <Stat label={t.doneStat} value={curDone} sub={`${Math.min(100, Math.round((curDone / Math.max(1, cur.days)) * 100))}%`} icon="✓" tone="matcha" />
            <Stat label={t.behindStat} value={behind > 0 ? `${behind} ${t.days}` : t.none2} sub={behind > 0 ? t.replanSub : t.onTrackSub} icon="⚡" tone={behind > 0 ? "shu" : "matcha"} />
          </div>
          <Bar value={curDone / Math.max(1, cur.days)} tone="shu" className="mt-4" height={8} />
          {behind > 0 && (
            <p className="mt-3 rounded-xl bg-shu-50 px-3.5 py-2.5 text-small font-bold text-shu-700">
              {t.behindWarnPre(behind, curMinutes || Math.min(180, 30 + behind * 12))}
              <a href={href("plan")} className="underline underline-offset-4">{t.behindWarnLink}</a>.
            </p>
          )}
        </Card>
      ) : (
        <Card className="bg-sumi-900 text-washi-50">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-jp text-caption tracking-[0.28em] text-washi-400">学習計画</p>
              <h3 className="mt-1 text-subhead font-extrabold">{t.planCta}</h3>
              <p className="mt-1.5 max-w-xl text-small leading-relaxed text-washi-300">
                {t.planCtaBody}
              </p>
            </div>
            <Button variant="primary" size="lg" onClick={() => navigate("plan")}>{t.createPlanBtn}</Button>
          </div>
        </Card>
      )}

      {/* ── идэвхийн зураг ── */}
      <Card className="card-quiet">
        <SectionTitle
          jp="学習記録"
          title={t.heatmapTitle}
          sub={t.heatmapSub(Object.values(doc.activity).filter((d) => d.xp > 0).length)}
        />
        {/* 320px дээр 20 долоо хоног бүтэн багтахын тулд нүд бага зэрэг жижигрэнэ. */}
        <div className="no-scrollbar flex gap-[2px] overflow-x-auto pb-1 sm:gap-[3px]">
          {Array.from({ length: 20 }, (_, w) => (
            <div key={w} className="flex flex-col gap-[2px] sm:gap-[3px]">
              {heat.slice(w * 7, w * 7 + 7).map((c) => (
                <span
                  key={c.key}
                  title={`${c.key} · ${c.xp} ${t.pointsUnit2}`}
                  className={cn("h-3 w-3 shrink-0 rounded-[3px] sm:h-[13px] sm:w-[13px]",
                    c.xp === 0 ? "bg-sumi-900/8"
                      : c.xp < 40 ? "bg-matcha-200"
                        : c.xp < 120 ? "bg-matcha-400"
                          : c.xp < 260 ? "bg-matcha-500"
                            : "bg-matcha-600")}
                />
              ))}
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 text-caption text-sumi-400">
          <span>{t.less}</span>
          {["bg-sumi-900/8", "bg-matcha-200", "bg-matcha-400", "bg-matcha-500", "bg-matcha-600"].map((c) => (
            <span key={c} className={cn("h-3 w-3 rounded-[3px]", c)} />
          ))}
          <span>{t.more}</span>
          <span className="ml-auto tabnum">{t.reviewsFromHistory(history.reduce((a, h) => a + h.n, 0).toLocaleString())}</span>
        </div>
      </Card>

      {/* ── эх сурвалж ── */}
      {data && (
        <div className="grid gap-4 sm:grid-cols-4">
          <Stat label={t.vocab} value={data.counts.vocab.toLocaleString()} sub="N5 → N1" icon="語" tone="shu" />
          <Stat label={t.kanji} value={data.counts.kanji.toLocaleString()} sub={t.strokesSubStat(data.counts.strokes.toLocaleString())} icon="漢" tone="ai" />
          <Stat label={t.grammar} value={data.counts.grammar} sub={t.mnTranslated} icon="文" tone="murasaki" />
          <Stat label={t.readingListeningStat} value={`${READING.length} · ${lessons.length}`} sub={t.inMongolian} icon="読" tone="matcha" />
        </div>
      )}

      {!data && <Spinner label={t.dataLoading} lang={language} />}
    </div>
  );
}

/** Өдрийн хэмжээний гурван сонголт — 15 / 30 / 60 мин, профайлд хадгална. */
function PaceSwitch({ value, onChange }: { value: PaceId; onChange: (minutes: number) => void }) {
  const { doc } = useStore();
  const t = ui[doc.profile.language ?? "mn"];
  const names: Record<PaceId, string> = { light: t.paceLight, steady: t.paceSteady, intense: t.paceIntense };
  return (
    <div role="group" aria-label={t.paceTitle} className="grid w-full grid-cols-3 items-center gap-0.5 rounded-xl border border-sumi-900/10 bg-sumi-900/[0.04] p-1 sm:flex sm:w-auto sm:gap-1">
      {PACE_PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onChange(p.minutes)}
          aria-pressed={value === p.id}
          title={`${names[p.id]} · ${t.paceSub(p.minutes)}`}
          className={cn(
            "min-h-11 min-w-0 whitespace-nowrap rounded-lg px-1 py-1 text-[11px] font-bold transition sm:min-h-0 sm:flex-none sm:px-2 sm:py-1.5 sm:text-caption",
            value === p.id
              ? "bg-white text-sumi-900 shadow-sm ring-1 ring-sumi-900/10"
              : "text-sumi-500 hover:text-sumi-900",
          )}
        >
          {names[p.id]}
        </button>
      ))}
    </div>
  );
}

interface MissionItem {
  id: string;
  icon: string;
  label: string;
  jp: string;
  target: number;
  unit: string;
  done: number;
  to: string;
  urgent?: number;
}

function ResumeCard({ id }: { id: string }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [word, setWord] = useState<{
    w: string; r: string; mn: string[] | null; en: string[];
    ex?: { ja: string; mn?: string; en?: string };
  } | null>(null);
  const [showExample, setShowExample] = useState(false);

  useEffect(() => {
    loadFullData().then((d) => {
      const v = d.byId.get(id);
      const k = d.kanjiByChar.get(id);
      if (v) {
        const ex = v.ex[0];
        setWord({
          w: v.w, r: v.r, mn: v.mn, en: v.en,
          ex: ex ? { ja: ex.ja, mn: ex.mn ?? undefined, en: ex.en ?? undefined } : undefined,
        });
      } else if (k) setWord({ w: k.k, r: k.on[0] ?? "", mn: k.mn, en: k.en });
    });
  }, [id]);

  const card = doc.srs[id];
  if (!word) return <Spinner />;

  return (
    <div className="card-flat flex min-w-0 flex-col justify-between p-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="kin">{t.recentlyViewed}</Chip>
          {card && <Chip tone="sumi">{t.stableDaysChip(Math.round(card.st))}</Chip>}
        </div>
        <p className="mt-3 font-jp text-display font-bold leading-none text-sumi-900">{word.w}</p>
        <div className="mt-1.5 flex items-center gap-2">
          {/* Ханзгүй үгэнд уншлага нь бичлэгтэйгээ ижил — давхар хэвлэхгүй. */}
          {needsReading(word.w, word.r) && <p className="font-jp text-small text-sumi-500">{word.r}</p>}
          <SpeakButton text={word.w} rate={doc.profile.rate} lang={language} label={t.audioPlay} />
        </div>
        <p className="mt-2 line-clamp-2 text-small text-sumi-700">{language === "en" ? (word.en.join("; ") || word.mn?.join(", ")) : (word.mn?.join(", ") || word.en.join("; "))}</p>
        {word.ex && (
          <div className="mt-2">
            <button
              onClick={() => setShowExample((v) => !v)}
              aria-expanded={showExample}
              className="rounded-lg border border-sumi-900/15 px-2.5 py-1.5 text-caption font-bold text-sumi-600 transition hover:border-shu-300 hover:text-shu-700"
            >
              {showExample ? t.exampleHide : t.exampleShow}
            </button>
            {showExample && (
              <div className="mt-2 rounded-lg bg-sumi-900/[0.035] px-3 py-2">
                <p className="text-small leading-relaxed text-sumi-800">
                  <Furigana text={word.ex.ja} show={doc.profile.furigana} />
                </p>
                {(word.ex.mn || word.ex.en) && (
                  <p className="mt-1 text-caption text-sumi-500">
                    {language === "en" ? word.ex.en ?? word.ex.mn : word.ex.mn ?? word.ex.en}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {/* «Мэднэ» нь ногоон (зөв, тайван), «Дахин» нь зөөлөн шар сануулга —
          улаан нь буруу гэсэн рефлекс төрүүлдэг байв. */}
      <div className="mt-4 flex gap-2">
        <Button size="sm" variant="matcha" className="flex-1" onClick={() => actions.grade(id, 2)}>{t.knowBtn}</Button>
        <Button size="sm" variant="kin" className="flex-1" onClick={() => actions.grade(id, 0)}>{t.againBtn}</Button>
      </div>
    </div>
  );
}

function TaskCard({
  to, k, tone, title, sub, badge,
}: { to: string; k: string; tone: "shu" | "ai" | "matcha" | "murasaki" | "kin"; title: string; sub: string; badge?: string }) {
  const tones: Record<string, string> = {
    shu: "bg-shu-50 text-shu-600", ai: "bg-ai-50 text-ai-600",
    matcha: "bg-matcha-50 text-matcha-600", murasaki: "bg-murasaki-50 text-murasaki-600", kin: "bg-kin-50 text-kin-600",
  };
  return (
    <a href={href(to)} className="card-flat flex min-w-0 items-start gap-3 p-4 transition hover:-translate-y-0.5 hover:border-shu-300">
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl font-mincho text-reading font-bold", tones[tone])}>{k}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-sm font-bold text-sumi-900">{title}</span>
        <span className="mt-0.5 block truncate text-caption text-sumi-500">{sub}</span>
      </span>
      {badge && <LevelBadge level={badge as Level} size="sm" />}
    </a>
  );
}
