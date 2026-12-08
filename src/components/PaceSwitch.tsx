import { cn } from "../utils/cn";
import { PACE_PRESETS, type PaceId } from "../lib/plan";
import { ui } from "../lib/i18n";
import { useStore } from "../lib/store";

/**
 * Өдрийн хэмжээний нэг удирдлага — Home болон Plan хоёулаа үүнийг
 * ашиглана. `dailyGoal`-ийг өөрчлөхөд Home, Sidebar, My Plan хамтдаа
 * шинэчлэгдэнэ (нэг эх сурвалж).
 */
export function PaceSwitch({ value, onChange }: { value: PaceId; onChange: (minutes: number) => void }) {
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
