import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { N2_MANIFEST } from "../lib/n2packs";
import { bootcampProgress, dayPassed, dayPct, loadBootcamp, nextDay, type DayRun } from "../lib/bootcamp";
import { Button, Card, Chip, SectionTitle } from "./ui";
import { ui } from "../lib/i18n";
import type { Level } from "../lib/types";

/**
 * N2 таамаг багц + 7 хоногийн эрчимт хөтөлбөрийн тууз.
 * Багцын асуулт нь `MistakeSource`-оор Алдааны дэвтэрт орж, тэнцээгүй
 * өдрийн алдаанууд мөн адил бүртгэгдэнэ.
 */
export function N2Packs({
  level, onStartPack, onStartDay, busy,
}: {
  level: Level;
  onStartPack: (packId: string, mode: "exam" | "practice") => void;
  onStartDay: (day: number) => void;
  busy?: boolean;
}) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  /** N2 биш түвшинд N2 агуулга нуугдана — тайлбартай, сонголтоор нээгдэнэ. */
  const [showN2, setShowN2] = useState(false);
  const [runs, setRuns] = useState<DayRun[]>(() => loadBootcamp().runs);

  /* Өөр хуудаснаас буцаж ирэхэд localStorage-оос дахин уншина. */
  useEffect(() => { setRuns(loadBootcamp().runs); }, []);
  const progress = useMemo(() => bootcampProgress(runs, N2_MANIFEST.bootcamp), [runs]);
  const next = nextDay(runs, N2_MANIFEST.bootcamp);

  if (level !== "N2" && !showN2) {
    return (
      <Card>
        <SectionTitle jp="予想" title={t.n2Title} sub={t.n2Sub} />
        <div className="mt-3 rounded-xl border border-kin-200 bg-kin-50/70 px-4 py-3">
          <p className="text-small font-semibold leading-relaxed text-kin-700">{t.n2OnlyLevel(level)}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => setShowN2(true)}>{t.n2ShowN2}</Button>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <SectionTitle jp="予想" title={t.n2Title} sub={t.n2Sub} />
      {level !== "N2" && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-kin-50/70 px-3 py-2">
          <p className="text-caption font-semibold text-kin-700">{t.n2OnlyLevel(level)}</p>
          <button type="button" onClick={() => setShowN2(false)} className="min-h-11 text-caption font-bold text-kin-700 underline underline-offset-4">{t.n2HideN2}</button>
        </div>
      )}

      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {N2_MANIFEST.packs.map((p) => (
          <div key={p.id} className="flex min-w-0 flex-col rounded-xl border border-sumi-900/10 bg-white/70 p-3.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-caption font-extrabold text-shu-600">N2</span>
              <Chip tone="sumi">{t.n2QCount(p.questionIds.length)}</Chip>
              <span className="ml-auto font-mono text-caption tabnum text-sumi-600">{t.n2Min(p.minutes)}</span>
            </div>
            <p className="mt-1.5 text-small font-extrabold leading-snug text-sumi-900">{language === "en" ? p.titleEn : p.title}</p>
            <p className="mt-1 text-caption leading-snug text-sumi-600">{language === "en" ? p.descEn : p.desc}</p>
            <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
              <Button size="sm" disabled={busy} onClick={() => onStartPack(p.id, "exam")}>{t.n2StartExam}</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onStartPack(p.id, "practice")}>{t.n2StartPractice}</Button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 border-t border-sumi-900/8 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-body-sm font-extrabold">{t.n2BootcampTitle}</p>
          <Chip tone={progress.passed === progress.total ? "matcha" : "kin"}>{t.n2DaysPassed(progress.passed, progress.total)}</Chip>
          {next === null && <span className="text-caption font-bold text-matcha-600">{t.n2AllDaysDone}</span>}
        </div>
        <p className="mt-1 text-small leading-relaxed text-sumi-600">{t.n2BootcampSub}</p>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {N2_MANIFEST.bootcamp.map((d) => {
            const done = progress.done.has(d.day);
            const best = progress.best[d.day];
            const isNext = d.day === next;
            /* Өгөгдлийн гарчиг «Өдөр 1: …» гэж эхэлдэг — давхардлыг арилгана. */
            const dayTitle = d.shortTitle.replace(/^Өдөр\s*\d+\s*[:\-–]\s*/i, "");
            const dayLabel = t.n2DayN(d.day);
            return (
              <button
                key={d.day}
                onClick={() => onStartDay(d.day)}
                disabled={busy}
                aria-label={`${dayLabel} · ${dayTitle} — ${t.n2DayStart}`}
                className={cn(
                  "flex min-h-11 min-w-0 flex-col rounded-xl border p-3 text-left transition disabled:opacity-50",
                  done ? "border-matcha-300 bg-matcha-50/70"
                    : isNext ? "border-kin-400 bg-kin-50/70"
                      : "border-sumi-900/10 bg-white/70 hover:border-ai-400",
                )}
              >
                <span className="flex items-center gap-1.5 text-caption font-extrabold text-sumi-600">
                  {dayLabel}
                  {done && <span className="text-matcha-600">✓</span>}
                </span>
                <span className="mt-0.5 line-clamp-2 text-small font-extrabold leading-snug text-sumi-900">{dayTitle}</span>
                <span className="mt-1 text-caption text-sumi-600">
                  {t.n2QCount(d.questionIds.length)} · {t.n2DayTarget(d.passTargetPct)}
                </span>
                <span className="mt-0.5 text-caption tabnum text-sumi-600">
                  {best ? `${dayPct(best.correct, best.total)}% · ${done ? t.n2DayDone : t.n2DayRedo}` : t.n2DayStart}
                </span>
              </button>
            );
          })}
        </div>

        {runs.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {N2_MANIFEST.bootcamp.filter((d) => progress.best[d.day]).slice(0, 7).map((d) => {
              const best = progress.best[d.day];
              const ok = dayPassed(d, best.correct, best.total);
              return (
                <div key={d.day} className="flex flex-wrap items-center gap-2 text-caption text-sumi-600">
                  <span className="font-mono tabnum">D{d.day}</span>
                  <span className="min-w-0 flex-1 truncate">{d.shortTitle}</span>
                  <span className={cn("font-bold tabnum", ok ? "text-matcha-600" : "text-shu-600")}>
                    {best.correct}/{best.total} · {dayPct(best.correct, best.total)}%
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}

export default N2Packs;
