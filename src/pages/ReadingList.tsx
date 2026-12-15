import { useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, useQuery } from "../lib/router";
import { useStore } from "../lib/store";
import { READING } from "../lib/data";
import type { Level } from "../lib/types";
import { LEVEL_LABEL } from "../lib/text";
import { Card, Chip, Empty, Input, LevelBadge } from "../components/ui";
import { ui } from "../lib/i18n";

const LEVELS: Level[] = ["N5", "N4", "N3", "N2", "N1"];

export default function ReadingList() {
  const { query, set } = useQuery();
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  /* Өмнө нь үргэлж N3-аар эхэлдэг байсан — одоо профайлын түвшинг дагана. */
  const level = (query.level as Level) ||
    (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current) || "N3";
  const allLevels = query.all === "1";
  const [q, setQ] = useState("");

  const list = useMemo(() => {
    let out = READING;
    if (!allLevels) out = out.filter((r) => r.level === level);
    const n = q.trim().toLowerCase();
    if (n) out = out.filter((r) => r.title.toLowerCase().includes(n) || r.titleJp.includes(n) ||
      r.body.join("").includes(n) || r.topic.toLowerCase().includes(n));
    return out;
  }, [level, q, allLevels]);

  const done = doc.readingDone;
  const doneCount = done.filter((id) => list.some((r) => r.id === id)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-caption font-medium tracking-[0.18em] text-shu-500">{t.termReading}</p>
          <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.readingStudio}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-sumi-600">
            <span>{allLevels ? t.allLevelsBtn : `${LEVEL_LABEL[language][level]} (${level})`}</span>
            <span aria-hidden className="h-1 w-1 rounded-full bg-sumi-400" />
            <span className="tabnum">{list.length} {t.lessonsUnit}</span>
            <span aria-hidden className="h-1 w-1 rounded-full bg-sumi-400" />
            <span className="tabnum">{doneCount} {t.doneUnit}</span>
          </p>
        </div>
      </div>

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.allLevelsBtn}>
          <button
            type="button"
            onClick={() => set({ all: "1", level: undefined })}
            aria-pressed={allLevels}
            className={cn(
              "h-9 shrink-0 rounded-lg px-3 text-small font-bold transition",
              allLevels ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900",
            )}
          >
            {t.allLevelsBtn}
          </button>
          {LEVELS.map((l) => {
            const on = !allLevels && level === l;
            return (
              <button
                key={l}
                type="button"
                onClick={() => set({ all: "", level: l })}
                aria-pressed={on}
                className={cn(
                  "h-9 min-w-9 shrink-0 rounded-lg px-2.5 font-mono text-small font-extrabold transition",
                  on ? "bg-sumi-900 text-washi-50" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900",
                )}
              >
                {l}
              </button>
            );
          })}
        </div>
        <Input value={q} onChange={setQ} placeholder={t.readingSearchPh} icon="🔎" className="w-full sm:ml-auto sm:max-w-xs" />
      </Card>

      {list.length === 0 && (
        <Empty icon="読" title={t.noLessons}
          sub={t.noLessonsSub} />
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((r) => {
          const isDone = done.includes(r.id);
          return (
            <a key={r.id} href={href("reading", r.id)}
              className={cn("card flex flex-col p-5 transition hover:-translate-y-1 hover:border-shu-300",
                isDone && "border-matcha-200 bg-matcha-50/40")}>
              <div className="flex items-start justify-between gap-2">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ai-50 font-mincho text-subhead font-bold text-ai-600">読</span>
                <div className="flex flex-col items-end gap-1.5">
                  <LevelBadge level={r.level} size="sm" />
                  {isDone && <Chip tone="matcha">{t.readDoneChip}</Chip>}
                </div>
              </div>
              <h3 className="mt-3.5 font-jp text-reading font-bold leading-snug text-sumi-900">{r.titleJp}</h3>
              {language === "mn" && <p className="mt-1 text-small font-semibold text-sumi-600">{r.title}</p>}
              <p className="mt-2.5 line-clamp-3 flex-1 text-small leading-relaxed text-sumi-600">
                {r.body[0]?.replace(/\{([^|{}]+)\|([^}]+)\}/g, "$1").slice(0, 110)}…
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sumi-900/8 pt-3 text-caption text-sumi-600">
                {language === "mn" && <Chip tone="sumi">{r.topic}</Chip>}
                <span>{r.minutes} {t.minutes}</span>
                <span className="ml-auto">{t.questionsN(r.questions.length)}</span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
