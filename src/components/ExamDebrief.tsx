import { useMemo, useState } from "react";
import { srsKeysToAdd } from "../lib/mistakes";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import type { ExamReviewItem } from "../lib/doc";
import type { ExamAssessment } from "../lib/jlpt";
import { clock, type PacingReport } from "../lib/jlpt";
import { estimateBand, type WeightedResult } from "../lib/examPack";
import { Button, Card, Chip, LevelBadge, Ring, SectionTitle } from "./ui";
import type { Level } from "../lib/types";
import { ui } from "../lib/i18n";

export interface DebriefPacing {
  id: string;
  name: string;
  report: PacingReport;
}

/**
 * Шалгалтын дараах дүгнэлт — Pass / Borderline / At-risk, хэсгийн босго,
 * pacing телеметр, шүүж болох асуултын задлан шинжилгээ.
 */
export function ExamDebrief({
  level, title, assessment, review, pacing, minutes, raw, weighted, onRetake, onExit,
}: {
  level: Level;
  title: string;
  assessment: ExamAssessment;
  review: ExamReviewItem[];
  pacing: DebriefPacing[];
  /** N2 багцын Mondai-жинтэй тооцоо — байхгүй бол харуулахгүй. */
  weighted?: WeightedResult | null;
  minutes: number;
  raw: { correct: number; total: number };
  onRetake: () => void;
  onExit: () => void;
}) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [filter, setFilter] = useState<"all" | "wrong" | "flagged" | "slow">("all");
  const [srsNote, setSrsNote] = useState<string | null>(null);
  const srs = useMemo(() => srsKeysToAdd(doc.mistakes, doc.srs), [doc.mistakes, doc.srs]);

  const verdictLabel = assessment.verdict === "pass" ? t.examVerdictPass
    : assessment.verdict === "borderline" ? t.examVerdictBorder : t.examVerdictRisk;
  const verdictTone = assessment.verdict === "pass" ? "matcha" : assessment.verdict === "borderline" ? "kin" : "shu";

  /* «Хэт удсан» босго — хэсэг бүрийн зорилтот хугацаанаас 1.5 дахин. */
  const slowIds = useMemo(() => {
    const set = new Set<number>();
    pacing.forEach((p) => {
      review.forEach((item, i) => {
        if (item.sid === p.id && item.spentMs > p.report.targetMs * 1.5) set.add(i);
      });
    });
    return set;
  }, [pacing, review]);

  const list = review
    .map((item, i) => ({ item, i }))
    .filter(({ item, i }) => {
      if (filter === "wrong") return !item.ok;
      if (filter === "flagged") return item.flagged;
      if (filter === "slow") return slowIds.has(i);
      return true;
    });

  const filters: { id: typeof filter; label: string }[] = [
    { id: "all", label: t.debriefFilterAll },
    { id: "wrong", label: t.debriefFilterWrong },
    { id: "flagged", label: t.debriefFilterFlagged },
    { id: "slow", label: t.debriefFilterSlow },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="text-center">
        <p className="text-caption font-medium tracking-[0.18em] text-shu-500">{t.termResultsAnnouncement}</p>
        <h1 className="mt-1 text-title font-extrabold leading-tight">{t.debriefTitle}</h1>
        <p className="mt-1 text-small text-sumi-500">{title}</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-6">
          <Ring value={assessment.total / Math.max(1, assessment.max)} size={118} stroke={10} tone={verdictTone}>
            <div className="text-center">
              <p className="font-mono text-title font-extrabold leading-none tabnum">{assessment.total}</p>
              <p className="mt-0.5 text-caption font-bold text-sumi-400">/ {assessment.max}</p>
              <p className="mt-1 text-caption font-bold leading-tight text-sumi-400">{t.examEstLabel}</p>
            </div>
          </Ring>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <LevelBadge level={level} size="sm" />
              <Chip tone={verdictTone}>{verdictLabel}</Chip>
              <span className={cn("text-caption font-bold", assessment.passed ? "text-matcha-600" : "text-shu-600")}>
                {assessment.passed ? t.passedC : t.failedC}
              </span>
            </div>
            <p className="mt-2 font-mono text-small font-bold tabnum text-sumi-700">
              {t.examRaw(raw.correct, raw.total, Math.round((raw.correct / Math.max(1, raw.total)) * 100))}
            </p>
            <p className="mt-2 text-small text-sumi-600">
              {assessment.scale === "jlpt"
                ? `${t.examTotalPassMark(assessment.passTotal)} · ${t.spentPre(minutes, assessment.passTotal, assessment.max)}`
                : t.examSprintNote}
            </p>
            {assessment.totalPassedSectionFailed && (
              <div className="mt-3 rounded-xl border border-shu-200 bg-shu-50 p-3">
                <p className="text-small font-extrabold text-shu-700">{t.sectionFloorTitle}</p>
                <ul className="mt-1 space-y-0.5">
                  {assessment.failed.map((f) => (
                    <li key={f.name} className="text-small leading-relaxed text-shu-700">
                      {t.examSectionFailAlert(f.name, f.score, f.mark)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* ── хэсгийн задаргаа + босго ── */}
        <div className="mt-6">
          <p className="text-body-sm font-extrabold">{t.examDebriefSections}</p>
          <div className="mt-3 space-y-4">
            {assessment.sections.map((s) => {
              const pct = Math.min(1, s.score / Math.max(1, s.max));
              const markPct = Math.min(1, s.mark / Math.max(1, s.max));
              return (
                <div key={s.name}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-body-sm font-bold text-sumi-800">{s.name}</span>
                    <span className="font-mono text-small font-bold tabnum text-sumi-500">
                      {s.correct}/{s.total} · {s.score}/{s.max}
                      <span className={cn("ml-2", s.below ? "text-shu-600" : "text-matcha-600")}>
                        {t.examSectionMark(s.score, s.mark)}
                      </span>
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-2 w-full overflow-hidden rounded-full bg-sumi-900/8">
                    <div className={cn("h-full rounded-full", s.below ? "bg-shu-500" : "bg-matcha-500")}
                      style={{ width: `${pct * 100}%` }} />
                  </div>
                  {/* Босгын тэмдэг — хэсгийн доод оноог харуулна. */}
                  <div className="relative h-2" aria-hidden>
                    <span className="absolute top-0 h-2 w-0.5 rounded bg-sumi-900/50" style={{ left: `${markPct * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-caption leading-relaxed text-sumi-400">
            {assessment.scale === "jlpt" ? t.examScaleNote : t.examEstNote}
          </p>
        </div>
      </Card>

      {/* ── жинтэй оноо (N2 багц) ── */}
      {weighted && weighted.max > 0 && (
        <Card>
          <SectionTitle jp="得点" title={t.n2Weighted} sub={t.n2Band} />
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {weighted.sections.filter((s) => s.weightedTotal > 0).map((s) => {
              const band = estimateBand(s.score);
              const name = s.key === "reading" ? t.n2Reading : s.key === "listening" ? t.n2Listening : t.n2Lang;
              return (
                <div key={s.key} className={cn("min-w-0 rounded-xl border p-3",
                  s.passed ? "border-matcha-300 bg-matcha-50/70" : "border-shu-200 bg-shu-50/60")}>
                  <p className="truncate text-caption font-bold text-sumi-500">{name}</p>
                  <p className="mt-0.5 font-mono text-lead font-extrabold tabnum">{s.score}<span className="text-caption text-sumi-400"> / 60</span></p>
                  <p className="text-caption tabnum text-sumi-400">{band.low}–{band.high} · {t.n2CutoffSection(19)}</p>
                  <p className="text-caption text-sumi-400">{t.n2CorrectModel(s.correct, s.total)}</p>
                </div>
              );
            })}
          </div>
          <p className={cn("mt-3 text-small font-extrabold", weighted.passed ? "text-matcha-700" : "text-shu-700")}>
            {t.n2CalcTotal(weighted.total, weighted.max)} · {weighted.passed ? t.n2CalcPass : t.n2CalcFail}
          </p>
          <p className="mt-1 text-caption leading-relaxed text-sumi-400">{t.n2WeightedNote}</p>
        </Card>
      )}

      {/* ── pacing ── */}
      <Card>
        <SectionTitle jp="時間" title={t.examPacingTitle} />
        <div className="space-y-3">
          {pacing.map((p) => {
            const sectionItems = review.filter((r) => r.sid === p.id);
            const slowest = p.report.slowest === null ? undefined : sectionItems[p.report.slowest];
            return (
            <div key={p.id} className="rounded-xl border border-sumi-900/8 bg-white/60 p-3.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-small font-extrabold text-sumi-800">{p.name}</p>
                <span className="font-mono text-caption tabnum text-sumi-500">{t.examPaceTarget(clock(p.report.budgetMs))}</span>
                <span className="font-mono text-caption tabnum text-sumi-500">{t.examPaceSpent(clock(p.report.spentMs))}</span>
                <span className={cn("ml-auto font-mono text-caption font-bold tabnum",
                  p.report.onPace ? "text-matcha-600" : "text-shu-600")}>
                  {p.report.onPace ? t.examPaceUnder(clock(-p.report.deltaMs)) : t.examPaceOver(clock(p.report.deltaMs))}
                </span>
              </div>
              {slowest && (
                <p className="mt-1.5 text-caption text-sumi-500">
                  {t.examSlowest((p.report.slowest ?? 0) + 1, clock(slowest.spentMs))}
                </p>
              )}
            </div>
            );
          })}
        </div>
      </Card>

      {/* ── шүүлтүүртэй задлан шинжилгээ ── */}
      <Card>
        <SectionTitle jp="復習" title={t.debriefReview} sub={`${list.length}/${review.length}`} />
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={cn("min-h-11 shrink-0 rounded-lg px-3 text-caption font-bold transition",
                filter === f.id ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}
            >
              {f.label}
            </button>
          ))}
        </div>

        {list.length === 0 ? (
          <p className="mt-4 text-small text-sumi-500">{t.debriefNone}</p>
        ) : (
          <ul className="mt-3 divide-y divide-sumi-900/8">
            {list.map(({ item, i }) => (
              <li key={`${item.sid}-${i}`} className="py-3.5">
                <div className="flex items-start gap-3">
                  <span className={cn("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-caption font-bold",
                    item.ok ? "bg-matcha-50 text-matcha-600" : "bg-shu-50 text-shu-600")}>
                    {item.ok ? "✓" : "✕"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-jp text-body font-bold leading-snug text-sumi-900">{item.prompt}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {item.star && <Chip tone="kin">★</Chip>}
                      {item.flagged && <Chip tone="kin">🚩</Chip>}
                      {slowIds.has(i) && <Chip tone="shu">{t.examSlowChip}</Chip>}
                      <span className="font-mono text-caption tabnum text-sumi-400">{clock(item.spentMs)}</span>
                    </div>
                    <p className="mt-1.5 text-small leading-relaxed text-sumi-600">
                      {t.debriefCorrect} <span className="font-bold text-matcha-600">{item.correct}</span>
                      {" · "}
                      {t.debriefGiven} <span className={cn("font-bold", item.ok ? "text-matcha-600" : "text-shu-600")}>{item.given}</span>
                    </p>
                    {item.explain && (
                      <p className="mt-1.5 whitespace-pre-line rounded-lg bg-sumi-900/[0.035] px-3 py-2 text-small leading-relaxed text-sumi-700">
                        {item.explain}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={onRetake}>{t.retakeBtn}</Button>
        {srs.added.length > 0 && (
          <Button
            variant="outline"
            onClick={() => {
              for (const e of srs.added) actions.queueSrs(e.key, e.level);
              setSrsNote(t.srsAdded(srs.added.length, srs.skipped));
            }}
          >
            {t.addAllSrs} ({srs.added.length})
          </Button>
        )}
        <Button variant="outline" onClick={() => { window.location.hash = "#/mistakes"; }}>{t.debriefMistakes}</Button>
        <Button variant="ghost" onClick={onExit}>{t.backToKinds}</Button>
        <Button variant="ghost" className="ml-auto" onClick={() => { window.location.hash = "#/progress"; }}>{t.analysisLink}</Button>
      </div>
      {srsNote && (
        <p className="rounded-xl border border-matcha-200 bg-matcha-50 px-4 py-2.5 text-small font-bold text-matcha-700">
          {srsNote}
        </p>
      )}
    </div>
  );
}

export default ExamDebrief;
