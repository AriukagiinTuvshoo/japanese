import { useMemo } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { navigate } from "../lib/router";
import { paceOf } from "../lib/plan";
import { adaptiveFocus } from "../lib/adaptive";
import type { Level } from "../lib/types";
import { Button, Chip } from "./ui";
import { ui } from "../lib/i18n";

const PILLAR_TEXT = {
  language: "readinessLang",
  reading: "readinessReading",
  listening: "readinessListening",
} as const;

/**
 * Адаптив өдрийн фокус — Home, Plan хуудсанд.
 * Зөвхөн бодит сул тал байвал гарна; минут нь preset-ийн хүрээнд.
 */
export function FocusBadge({ level, className }: { level: Level; className?: string }) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const pace = paceOf(doc.profile.dailyGoal);
  const focus = useMemo(() => adaptiveFocus(doc, level, pace.minutes), [doc, level, pace.minutes]);
  if (!focus) return null;

  const pillar = t[PILLAR_TEXT[focus.pillar]] as string;
  const line = focus.drillCount > 0
    ? t.focusLine(pillar, focus.pct, focus.drillCount)
    : t.focusLineNoDrills(pillar, focus.pct);

  return (
    <div className={cn("flex flex-wrap items-start gap-x-3 gap-y-2 rounded-2xl border border-kin-200 bg-kin-50/70 px-4 py-3.5", className)}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-kin-500 font-mincho text-reading font-bold text-white">弱</span>
      <div className="min-w-0 flex-1 basis-[12rem]">
        <p className="text-small font-extrabold text-kin-700">{t.focusTitle}</p>
        <p className="mt-0.5 text-small leading-relaxed text-sumi-700">{line}</p>
      </div>
      {/* Чип нь бие даасан мөр болж чадна — 320px дээр текстийн багана дотор
          шахагдвал хэвтээ халилт үүсдэг байв. */}
      <Chip tone="kin" className="sm:mt-0.5">{t.focusBudget(focus.minutes, pace.minutes)}</Chip>
      <Button
        size="sm"
        className="w-full sm:ml-auto sm:w-auto"
        onClick={() => navigate(focus.to)}
      >
        {t.focusCta}
      </Button>
    </div>
  );
}

export default FocusBadge;
