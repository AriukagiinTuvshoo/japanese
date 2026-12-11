import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { navigate } from "../lib/router";
import { readiness, type PillarId } from "../lib/readiness";
import { LEVELS, type Level } from "../lib/types";
import { Bar, Button, Card, Chip, LevelBadge, Ring, SectionTitle, Select } from "./ui";
import { ui } from "../lib/i18n";

/** Тулгуурын монгол нэр — t-ээс уншина. */
export function pillarLabel(
  t: { readinessLang: string; readinessReading: string; readinessListening: string },
  id: PillarId,
): string {
  return id === "language" ? t.readinessLang : id === "reading" ? t.readinessReading : t.readinessListening;
}

/**
 * JLPT бэлэн байдлын индекс — Progress-ийн шинжилгээний гол карт.
 * Түвшин сонгох, 3 тулгуур, шалгалтын чиг хандлага, сул 3 цэг.
 */
export function ReadinessCard({ initialLevel }: { initialLevel?: Level }) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const current: Level = doc.profile.current === "zero" ? doc.profile.target : doc.profile.current;
  const [level, setLevel] = useState<Level>(initialLevel ?? current);
  /* Дээд глобал түвшин солигдоход дотоод dropdown хамт шинэчлэгдэнэ. */
  useEffect(() => { setLevel(initialLevel ?? current); }, [current, initialLevel]);
  const r = useMemo(() => readiness(doc, level), [doc, level]);

  const tone = r.score >= 70 ? "matcha" : r.score >= 45 ? "kin" : "shu";
  const trendMax = Math.max(100, ...r.trend.map((p) => p.pct));

  return (
    <Card>
      <SectionTitle
        jp="準備"
        title={t.readinessTitle}
        sub={t.readinessSub}
        right={
          <Select
            value={level}
            onChange={(v) => setLevel(v as Level)}
            options={LEVELS.map((l) => ({ id: l, label: l }))}
          />
        }
      />

      {!r.hasData ? (
        <div className="rounded-2xl border border-dashed border-sumi-900/15 bg-sumi-900/[0.02] p-4">
          <p className="text-small leading-relaxed text-sumi-600">{t.readinessNoData}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" className="text-white" onClick={() => navigate(`quiz?level=${level}`)}>{t.quizHero}</Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`mock?level=${level}`)}>{t.mockHero}</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-6">
            <Ring value={r.score / 100} size={110} stroke={9} tone={tone}>
              <div className="text-center">
                <p className="font-mono text-title font-extrabold leading-none tabnum">{r.score}%</p>
                <p className="mt-1 text-caption font-bold text-sumi-600">/ 100</p>
              </div>
            </Ring>
            <div className="min-w-0 flex-1 space-y-3">
              {r.pillars.map((p) => {
                const label = pillarLabel(t, p.id);
                return (
                  <div key={p.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-small font-bold text-sumi-700">{label}</span>
                      <span className="font-mono text-caption tabnum text-sumi-600">
                        {p.hasData ? t.readinessPillarMeta(p.correct, p.total, Math.round((p.accuracy ?? 0) * 100)) : "—"}
                      </span>
                    </div>
                    <Bar value={p.hasData ? p.score / 100 : 0} tone={p.score >= 70 ? "matcha" : p.score >= 45 ? "kin" : "shu"} className="mt-1.5" height={6} />
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {p.mistakes > 0 && <Chip tone="shu" className="max-w-full whitespace-normal text-left leading-snug">{t.readinessMistakePenalty(p.mistakes)}</Chip>}
                      {!p.hasData && <span className="text-caption text-sumi-600">{t.readinessNoData}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-sumi-900/8 pt-4">
            <p className="text-body-sm font-extrabold">{t.readinessTrend}</p>
            {r.trend.length === 0 ? (
              <p className="mt-1.5 text-small text-sumi-600">{t.readinessTrendEmpty}</p>
            ) : (
              <div className="mt-3 flex h-20 items-end gap-1.5" aria-hidden>
                {r.trend.map((p) => (
                  <div key={`${p.at}-${p.pct}`} className="flex h-full flex-1 items-end" title={`${p.pct}% · ${p.total}/${p.max}`}>
                    <div
                      className={cn("w-full rounded-t", p.pct >= 70 ? "bg-matcha-500" : p.pct >= 50 ? "bg-kin-500" : "bg-shu-500")}
                      style={{ height: `${Math.max(4, (p.pct / trendMax) * 100)}%` }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-sumi-900/8 pt-4">
            <p className="text-body-sm font-extrabold">{t.readinessWeakTitle}</p>
            <ul className="mt-2 divide-y divide-sumi-900/8">
              {r.weakSpots.map((w) => {
                const p = r.pillars.find((x) => x.id === w.id);
                return (
                  <li key={w.id} className="flex flex-wrap items-center gap-2 py-2.5">
                    <LevelBadge level={level} size="sm" />
                    <span className="text-small font-bold text-sumi-800">{pillarLabel(t, w.id)}</span>
                    <span className="font-mono text-caption tabnum text-sumi-600">{w.score}%</span>
                    {p && p.mistakes > 0 && <Chip tone="shu" className="max-w-full whitespace-normal text-left leading-snug">{t.readinessMistakePenalty(p.mistakes)}</Chip>}
                    <button
                      onClick={() => navigate(w.to)}
                      className="ml-auto min-h-11 rounded-lg border border-ai-200 bg-ai-50 px-3 text-caption font-bold text-ai-700 transition hover:border-ai-400"
                    >
                      {t.readinessDrill}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="mt-3 text-caption leading-relaxed text-sumi-600">{t.readinessNote}</p>
        </>
      )}
    </Card>
  );
}

export default ReadinessCard;
