import { useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { contrastFor, oppositeSide, type GrammarContrast } from "../lib/grammarContrast";
import { Chip, LevelBadge } from "./ui";
import { ui } from "../lib/i18n";

/**
 * Төстэй дүрмийн харьцуулалт — дүрмийн детал болон Алдааны дэвтэрт.
 * Хос бүр: холбох дүрэм, монгол нюанс, 1 шалгалт. Хариултыг хадгалахгүй —
 * энэ нь ойлголтыг шалгах богино дасгал.
 */
export function GrammarContrastBlock({ grammarId, className }: { grammarId: string; className?: string }) {
  const list = contrastFor(grammarId);
  if (!list.length) return null;
  return (
    <div className={cn("space-y-3", className)}>
      {list.map((c) => <ContrastCard key={c.id} c={c} grammarId={grammarId} />)}
    </div>
  );
}

function ContrastCard({ c, grammarId }: { c: GrammarContrast; grammarId: string }) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [picked, setPicked] = useState<number | null>(null);
  const other = oppositeSide(c, grammarId);

  return (
    <div className="rounded-2xl border border-murasaki-200/70 bg-murasaki-50/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="murasaki">{t.contrastTitle}</Chip>
        <span className="font-jp text-small font-bold text-sumi-500">{c.title}</span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-sumi-900/10 bg-white/70 p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <LevelBadge level={c.a.lvl} size="sm" />
            <span className="font-jp text-body font-extrabold text-sumi-900">{c.a.p}</span>
            {c.a.id === grammarId && <Chip tone="ai">{t.contrastThis}</Chip>}
          </div>
          <p className="mt-1.5 text-small leading-relaxed text-sumi-600">{c.a.gist}</p>
        </div>
        <div className="rounded-xl border border-murasaki-200 bg-white/80 p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <LevelBadge level={c.b.lvl} size="sm" />
            <span className="font-jp text-body font-extrabold text-sumi-900">{c.b.p}</span>
            {c.b.id === grammarId && <Chip tone="ai">{t.contrastThis}</Chip>}
          </div>
          <p className="mt-1.5 text-small leading-relaxed text-sumi-600">{c.b.gist}</p>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <p className="text-small leading-relaxed">
          <span className="font-extrabold text-murasaki-600">{t.contrastRule}: </span>
          <span className="text-sumi-700">{c.rule}</span>
        </p>
        <p className="text-small leading-relaxed">
          <span className="font-extrabold text-murasaki-600">{t.contrastNuance}: </span>
          <span className="text-sumi-700">{c.nuance}</span>
        </p>
      </div>

      <div className="mt-3 rounded-xl border border-dashed border-murasaki-300/70 bg-white/60 p-3">
        <p className="text-caption font-extrabold uppercase tracking-[0.16em] text-murasaki-600">{t.contrastCheck}</p>
        <p className="mt-1.5 font-jp text-body font-bold text-sumi-900">{c.check.prompt}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {c.check.options.map((o, i) => (
            <button
              key={o}
              onClick={() => setPicked(i)}
              disabled={picked !== null}
              className={cn(
                "min-h-11 rounded-lg border px-3 text-small font-bold transition",
                picked === null && "border-sumi-900/12 bg-white/80 text-sumi-800 hover:border-murasaki-400",
                picked !== null && i === c.check.answer && "border-matcha-400 bg-matcha-50 text-matcha-700",
                picked === i && i !== c.check.answer && "border-shu-400 bg-shu-50 text-shu-700",
                picked !== null && i !== c.check.answer && i !== picked && "border-sumi-900/10 bg-white/50 text-sumi-400",
              )}
            >
              {o}
            </button>
          ))}
        </div>
        {picked !== null && (
          <div className="mt-2">
            <p className={cn("text-small font-extrabold", picked === c.check.answer ? "text-matcha-600" : "text-shu-600")}>
              {picked === c.check.answer ? `✓ ${t.contrastRight}` : `✕ ${t.contrastWrong(c.check.options[c.check.answer])}`}
            </p>
            <p className="mt-1 text-small leading-relaxed text-sumi-600">{c.check.explain}</p>
            <button
              onClick={() => setPicked(null)}
              className="mt-2 min-h-11 rounded-lg px-3 text-small font-bold text-ai-600 underline underline-offset-4"
            >
              {t.contrastReset}
            </button>
          </div>
        )}
      </div>

      <p className="mt-2 text-caption text-sumi-400">
        {t.contrastThis}: <span className="font-jp font-bold">{other.p}</span> · {other.gist}
      </p>
    </div>
  );
}

export default GrammarContrastBlock;
