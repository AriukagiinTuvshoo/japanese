import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { ui } from "../lib/i18n";

/**
 * Фуриганаг дэлгэцээс шууд асаах/унтраах.
 * Өмнө нь зөвхөн «Бүртгэл → Сурах тохиргоо» дотор байсан тул уншиж байхдаа
 * түвшин сольж туршихад 3 товшилт шаарддаг байв. Утга нь ижил
 * `profile.furigana` — синк/нөөц хэвээр.
 */
export function FuriganaToggle({ className }: { className?: string }) {
  const { doc, actions } = useStore();
  const t = ui[doc.profile.language ?? "mn"];
  const on = doc.profile.furigana;

  return (
    <button
      type="button"
      onClick={() => actions.patchProfile({ furigana: !on })}
      aria-pressed={on}
      title={t.furiganaToggle}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-small font-bold transition",
        on
          ? "border-shu-300 bg-shu-50 text-shu-700"
          : "border-sumi-900/15 bg-white/70 text-sumi-500 hover:text-sumi-800",
        className,
      )}
    >
      <span aria-hidden className="font-jp text-caption">ふ</span>
      <span className="font-mono text-caption">{on ? "ON" : "OFF"}</span>
    </button>
  );
}
