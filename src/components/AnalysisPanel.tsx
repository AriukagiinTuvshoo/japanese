import { useState } from "react";
import { useStore } from "../lib/store";
import { cn } from "../utils/cn";
import type { Question } from "../lib/study";
import { Chip } from "./ui";
import { ui } from "../lib/i18n";

/**
 * «🔍 Яагаад гэдгийг харах» — багц асуултын дүн шинжилгээ.
 * Гол шалтгаан, сонголтын харьцуулалт, түлхүүр үг (+SRS), ханз, урхи.
 */
export function AnalysisPanel({ q, className }: { q: Question; className?: string }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const a = q.analysis;
  if (!a) return null;

  const addSrs = (id: string) => {
    actions.queueSrs(id, "N2");
    setAdded((s) => ({ ...s, [id]: true }));
  };
  const vocab = a.vocab ?? [];
  const kanji = a.kanji ?? [];
  const distractors = a.distractors ?? [];

  return (
    <div className={cn("mt-4 space-y-3 rounded-2xl border border-ai-200/70 bg-ai-50/40 p-3.5 sm:p-4", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-caption font-bold tracking-[0.14em] text-ai-600">{t.termExplanation}</span>
        <p className="text-small font-extrabold text-sumi-900">{t.analysisCore}</p>
        {typeof a.mondai === "number" && <Chip tone="ai">{t.questionsN(a.mondai)}</Chip>}
        {typeof a.weight === "number" && <Chip tone="sumi">{t.n2WeightLabel(a.weight)}</Chip>}
      </div>

      <p className="min-w-0 break-words text-small leading-relaxed text-sumi-700">{a.core ?? q.explain}</p>

      {a.keyPoint && (
        <div className="rounded-xl border border-kin-200 bg-kin-50/70 px-3 py-2">
          <p className="text-caption font-bold text-kin-700">{t.analysisKeyPoint}</p>
          <p className="mt-0.5 break-words text-small leading-relaxed text-sumi-700">{a.keyPoint}</p>
        </div>
      )}

      <div>
        <p className="text-caption font-bold text-sumi-500">{t.analysisDistractors}</p>
        <ul className="mt-1.5 space-y-1">
          {q.options.map((o, i) => {
            const ok = i === q.answer;
            return (
              <li key={i} className={cn("flex min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 text-small",
                ok ? "bg-matcha-50 text-matcha-700" : "bg-white/60 text-sumi-600")}>
                <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded font-mono text-caption font-bold",
                  ok ? "bg-matcha-500 text-white" : "bg-sumi-900/8 text-sumi-500")}>{ok ? "✓" : i + 1}</span>
                <span className="min-w-0 break-words">{o}{ok && <span className="ml-1.5 text-caption font-bold">({t.analysisCorrectOption})</span>}</span>
              </li>
            );
          })}
        </ul>
        {distractors.length > 0 && (
          <ul className="mt-2 space-y-1 text-caption leading-relaxed text-sumi-600">
            {distractors.map((d, i) => <li key={i} className="break-words">· {d}</li>)}
          </ul>
        )}
      </div>

      {vocab.length > 0 && (
        <div>
          <p className="text-caption font-bold text-sumi-500">{t.analysisVocab}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {vocab.map((v) => (
              <span key={v.id} className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-full border border-sumi-900/10 bg-white/80 py-1 pl-2.5 pr-1">
                <span className="font-jp text-small font-bold text-sumi-900">{v.w}</span>
                <span className="text-caption text-sumi-500">{v.r}</span>
                <span className="min-w-0 break-words text-caption text-sumi-600">{v.mn}</span>
                <button
                  onClick={() => addSrs(v.id)}
                  disabled={!!added[v.id] || !!doc.srs[v.id]}
                  aria-label={`${v.w} ${t.analysisAddSrs}`}
                  className="min-h-11 shrink-0 rounded-full bg-ai-600 px-3 text-caption font-bold text-white disabled:bg-matcha-500"
                >
                  {added[v.id] || doc.srs[v.id] ? t.analysisAdded : t.analysisAddSrs}
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {kanji.length > 0 && (
        <div>
          <p className="text-caption font-bold text-sumi-500">{t.analysisKanji}</p>
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {kanji.map((k) => (
              <li key={k.c} className="flex min-w-0 items-center gap-2 rounded-lg bg-white/70 px-2.5 py-1.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-sumi-900 font-jp text-small font-bold text-washi-50">{k.c}</span>
                <span className="min-w-0 break-words text-caption text-sumi-600">
                  {[k.on && `${t.onShort} ${k.on}`, k.kun && `${t.kunShort} ${k.kun}`, k.mn].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {a.rationale && (
        <div className="border-t border-ai-200/60 pt-2">
          <p className="text-caption font-bold text-sumi-400">{t.analysisRationale}</p>
          <p className="mt-0.5 break-words text-caption leading-relaxed text-sumi-500">{a.rationale}</p>
        </div>
      )}

    </div>
  );
}

export default AnalysisPanel;
