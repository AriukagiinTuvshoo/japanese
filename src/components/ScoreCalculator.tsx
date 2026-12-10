import { useMemo, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { Button, Card, Chip } from "./ui";
import { ui } from "../lib/i18n";
import { LISTENING_MONDAI, estimateBand, sectionCutoff, totalCutoff, weightedSection, type PackBucket } from "../lib/examPack";

/**
 * «Оноо тооцогч» — цаасан шалгалтын зөв хариултыг Mondai тус бүрээр оруулж,
 * жинтэй тооцоо (0–60 × 3) гаргана. Сонсголыг гараар бөглөнө.
 */
export interface CalcRow { key: string; bucket: PackBucket; label: string; weight: number; count: number }

export const CALC_ROWS: CalcRow[] = [
  { key: "m1", bucket: "lang", label: "問題1 漢字読み", weight: 1.0, count: 5 },
  { key: "m2", bucket: "lang", label: "問題2 表記", weight: 1.0, count: 5 },
  { key: "m3", bucket: "lang", label: "問題3 語形成", weight: 1.0, count: 3 },
  { key: "m4", bucket: "lang", label: "問題4 文脈規定", weight: 1.2, count: 7 },
  { key: "m5", bucket: "lang", label: "問題5 言い換え", weight: 1.2, count: 5 },
  { key: "m6", bucket: "lang", label: "問題6 用法", weight: 1.5, count: 5 },
  { key: "m7", bucket: "lang", label: "問題7 文法形式", weight: 1.2, count: 12 },
  { key: "m8", bucket: "lang", label: "問題8 ★並べ替え", weight: 1.5, count: 5 },
  { key: "m9", bucket: "lang", label: "問題9 文章の文法", weight: 1.4, count: 5 },
  { key: "m10", bucket: "reading", label: "問題10 短文読解", weight: 2.0, count: 5 },
  { key: "m11", bucket: "reading", label: "問題11 中文読解", weight: 2.8, count: 9 },
  { key: "m12", bucket: "reading", label: "問題12 統合理解", weight: 3.5, count: 2 },
  { key: "m13", bucket: "reading", label: "問題13 主張理解", weight: 4.0, count: 3 },
  { key: "m14", bucket: "reading", label: "問題14 情報検索", weight: 3.5, count: 4 },
  ...LISTENING_MONDAI.map((l) => ({ key: `l${l.id}`, bucket: "listening" as PackBucket, label: l.label, weight: l.weight, count: l.count })),
];

const GROUPS: { bucket: PackBucket; title: string }[] = [
  { bucket: "lang", title: "lang" },
  { bucket: "reading", title: "reading" },
  { bucket: "listening", title: "listening" },
];

/** Зөв хариултын тооноос оноог бодно. */
export function calcScores(correct: Record<string, number>, level: "N2" = "N2") {
  const sections = GROUPS.map((g) => {
    const rows = CALC_ROWS.filter((r) => r.bucket === g.bucket);
    const wTot = rows.reduce((a, r) => a + r.count * r.weight, 0);
    const wOk = rows.reduce((a, r) => a + Math.min(r.count, Math.max(0, correct[r.key] ?? 0)) * r.weight, 0);
    const total = rows.reduce((a, r) => a + r.count, 0);
    const ok = rows.reduce((a, r) => a + Math.min(r.count, Math.max(0, correct[r.key] ?? 0)), 0);
    return weightedSection(level, g.bucket, wOk, wTot, ok, total);
  });
  const total = sections.reduce((a, s) => a + s.score, 0);
  const max = sections.reduce((a, s) => a + (s.key === "reading" ? 60 : 60), 0);
  const failed = sections.filter((s) => !s.passed).map((s) => s.key);
  const passed = total >= totalCutoff("N2") && failed.length === 0;
  return { sections, total, max, passed, failed };
}

export function ScoreCalculator() {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [correct, setCorrect] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState(false);
  const result = useMemo(() => calcScores(correct), [correct]);
  /** Enter — дараагийн талбар. 19 талбарыг гараар бөглөхөд хулгана
      шаардлагагүй; утга нь focus дээр бүтнээр сонгогдоно. */
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const groupTitle = (b: PackBucket) => (b === "lang" ? t.n2Lang : b === "reading" ? t.n2Reading : t.n2Listening);
  const groupScore = (b: PackBucket) => result.sections.find((s) => s.key === b)?.score ?? 0;
  const filled = CALC_ROWS.filter((r) => (correct[r.key] ?? 0) > 0).length;

  const copy = async () => {
    const lines = [
      `JLPT N2 — ${t.n2CalculatorTitle}`,
      ...result.sections.map((s) => `${groupTitle(s.key)}: ${s.score}/60 (${s.correct}/${s.total})`),
      `${t.n2CalcTotal(result.total, result.max)} · ${result.passed ? t.n2CalcPass : t.n2CalcFail}`,
      t.n2CalcNote,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="kin">計算</Chip>
        <h3 className="text-heading font-extrabold">{t.n2CalculatorTitle}</h3>
      </div>
      <p className="mt-1 text-small leading-relaxed text-sumi-500">{t.n2CalculatorSub}</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {GROUPS.map((g) => (
          <div key={g.bucket} className="min-w-0 rounded-xl border border-sumi-900/8 bg-white/60 p-3">
            <p className="flex items-baseline justify-between gap-2 text-small font-extrabold text-sumi-800">
                {groupTitle(g.bucket)}
                <span className="font-mono text-caption font-bold tabnum text-sumi-500">{groupScore(g.bucket)}/60</span>
              </p>
            <ul className="mt-2 space-y-1.5">
              {CALC_ROWS.filter((r) => r.bucket === g.bucket).map((r) => (
                <li key={r.key} className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-caption text-sumi-600" title={r.label}>{r.label}</span>
                  <span className="shrink-0 font-mono text-caption tabnum text-sumi-400">/{r.count}</span>
                  <input
                    type="number"
                    min={0}
                    max={r.count}
                    step={1}
                    inputMode="numeric"
                    aria-label={`${r.label} зөв`}
                    value={correct[r.key] ?? 0}
                    ref={(el) => { inputs.current[CALC_ROWS.indexOf(r)] = el; }}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      const i = CALC_ROWS.indexOf(r);
                      const next = inputs.current[i + 1];
                      if (next) { next.focus(); next.select(); }
                    }}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(r.count, Math.floor(Number(e.target.value) || 0)));
                      setCorrect((s) => ({ ...s, [r.key]: v }));
                    }}
                    className="h-11 w-16 shrink-0 rounded-lg border border-sumi-900/12 bg-white/80 px-2 text-center text-base font-semibold tabnum text-sumi-900 outline-none focus:border-shu-400"
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        {result.sections.map((s) => {
          const band = estimateBand(s.score);
          return (
            <div key={s.key} className={cn("min-w-0 rounded-xl border p-3",
              s.passed ? "border-matcha-300 bg-matcha-50/70" : "border-shu-200 bg-shu-50/60")}>
              <p className="truncate text-caption font-bold text-sumi-500">{groupTitle(s.key)}</p>
              <p className="mt-0.5 font-mono text-lead font-extrabold tabnum">{s.score}<span className="text-caption font-bold text-sumi-400"> / 60</span></p>
              <p className="text-caption tabnum text-sumi-400">{t.n2Band} {band.low}–{band.high}</p>
              <p className="text-caption tabnum text-sumi-400">{t.n2Cutoff(sectionCutoff("N2"))}</p>
            </div>
          );
        })}
        <div className={cn("min-w-0 rounded-xl border p-3",
          result.passed ? "border-matcha-400 bg-matcha-100/70" : "border-shu-300 bg-shu-100/60")}>
          <p className="truncate text-caption font-bold text-sumi-500">{t.n2CalcTotal(result.total, result.max)}</p>
          <p className="mt-0.5 font-mono text-lead font-extrabold tabnum">{result.total}</p>
          <p className={cn("text-small font-extrabold", result.passed ? "text-matcha-700" : "text-shu-700")}>
            {result.passed ? t.n2CalcPass : t.n2CalcFail}
          </p>
          <p className="text-caption text-sumi-400">{t.n2Cutoff(totalCutoff("N2"))}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => void copy()}>{copied ? t.n2Copied : t.n2Copy}</Button>
        <Button size="sm" variant="ghost" onClick={() => setCorrect({})}>{language === "en" ? "Reset" : "Цэвэрлэх"}</Button>
        <span className="font-mono text-caption tabnum text-sumi-400">
          {filled}/{CALC_ROWS.length} {language === "en" ? "filled" : "талбар бөглөсөн"}
        </span>
        <span className="w-full text-caption text-sumi-400 sm:ml-auto sm:w-auto">
          {language === "en" ? "Enter moves to the next field." : "Enter — дараагийн талбар"}
        </span>
      </div>
      <p className="mt-2 text-caption leading-relaxed text-sumi-400">{t.n2CalcNote}</p>
    </Card>
  );
}

export default ScoreCalculator;
