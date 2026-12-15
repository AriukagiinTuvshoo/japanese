import { useMemo, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { Button, Card, Chip } from "./ui";
import { ui } from "../lib/i18n";
import {
  LISTENING_MONDAI, estimateBand, sectionCutoff, totalCutoff, type PackBucket,
} from "../lib/examPack";
import type { Level } from "../lib/types";

/**
 * «Оноо тооцогч» — цаасан шалгалтын зөв хариултыг Mondai тус бүрээр оруулж,
 * жинтэй тооцоо (0–60 × 3, нийт 180) гаргана. Сонсголыг гараар бөглөнө.
 * Mondai бүтэц нь N2-ийн загвар — үүнийг гарчигт тодорхой заана.
 */
export interface CalcRow {
  key: string;
  bucket: PackBucket;
  label: string;
  mn: string;
  en: string;
  weight: number;
  count: number;
}

const LISTENING_MN: Record<number, string> = {
  1: "Даалгавар ойлголт", 2: "Урт ярианы ойлголт", 3: "Ерөнхий агуулга",
  4: "Шууд хариулт", 5: "Нэгдсэн ойлголт",
};
const LISTENING_EN: Record<number, string> = {
  1: "Task comprehension", 2: "Long dialogue comprehension", 3: "Overall comprehension",
  4: "Quick response", 5: "Integrated comprehension",
};

export const CALC_ROWS: CalcRow[] = [
  { key: "m1", bucket: "lang", label: "問題1 漢字読み", mn: "Ханзны уншилт", en: "Kanji reading", weight: 1.0, count: 5 },
  { key: "m2", bucket: "lang", label: "問題2 表記", mn: "Зөв бичлэг", en: "Orthography", weight: 1.0, count: 5 },
  { key: "m3", bucket: "lang", label: "問題3 語形成", mn: "Үг бүрдэл", en: "Word formation", weight: 1.0, count: 3 },
  { key: "m4", bucket: "lang", label: "問題4 文脈規定", mn: "Өгүүлбэрт тохирох үг", en: "Contextual vocabulary", weight: 1.2, count: 7 },
  { key: "m5", bucket: "lang", label: "問題5 言い換え", mn: "Ижил утга", en: "Paraphrase", weight: 1.2, count: 5 },
  { key: "m6", bucket: "lang", label: "問題6 用法", mn: "Үгийн хэрэглээ", en: "Word usage", weight: 1.5, count: 5 },
  { key: "m7", bucket: "lang", label: "問題7 文法形式", mn: "Дүрмийн хэлбэр", en: "Grammar form", weight: 1.2, count: 12 },
  { key: "m8", bucket: "lang", label: "問題8 ★並べ替え", mn: "★ Өгүүлбэр эрэмбэлэх", en: "★ Sentence ordering", weight: 1.5, count: 5 },
  { key: "m9", bucket: "lang", label: "問題9 文章の文法", mn: "Эх дэх дүрэм", en: "Grammar in text", weight: 1.4, count: 5 },
  { key: "m10", bucket: "reading", label: "問題10 短文読解", mn: "Богино эх ойлголт", en: "Short passage", weight: 2.0, count: 5 },
  { key: "m11", bucket: "reading", label: "問題11 中文読解", mn: "Дунд эх ойлголт", en: "Medium passage", weight: 2.8, count: 9 },
  { key: "m12", bucket: "reading", label: "問題12 統合理解", mn: "Харьцуулсан ойлголт", en: "Integrated reading", weight: 3.5, count: 2 },
  { key: "m13", bucket: "reading", label: "問題13 主張理解", mn: "Гол санаа ойлголт", en: "Main idea", weight: 4.0, count: 3 },
  { key: "m14", bucket: "reading", label: "問題14 情報検索", mn: "Мэдээлэл хайлт", en: "Information search", weight: 3.5, count: 4 },
  ...LISTENING_MONDAI.map((l) => ({
    key: `l${l.id}`, bucket: "listening" as PackBucket, label: l.label,
    mn: LISTENING_MN[l.id] ?? "", en: LISTENING_EN[l.id] ?? "", weight: l.weight, count: l.count,
  })),
];

const GROUPS: { bucket: PackBucket; title: string }[] = [
  { bucket: "lang", title: "lang" },
  { bucket: "reading", title: "reading" },
  { bucket: "listening", title: "listening" },
];

/** Хэсэг бүрийн дээд оноо — энэ тооцогч N2 бүтэцтэй тул 60, нийт 180. */
export const CALC_SECTION_MAX = 60;

/** Зөв хариултын тооноос оноог бодно. Босго нь сонгосон түвшний албан ёсны утга. */
export function calcScores(correct: Record<string, number>, level: Level = "N2") {
  const cutoff = sectionCutoff(level);
  const sections = GROUPS.map((g) => {
    const rows = CALC_ROWS.filter((r) => r.bucket === g.bucket);
    const wTot = rows.reduce((a, r) => a + r.count * r.weight, 0);
    const wOk = rows.reduce((a, r) => a + Math.min(r.count, Math.max(0, correct[r.key] ?? 0)) * r.weight, 0);
    const total = rows.reduce((a, r) => a + r.count, 0);
    const ok = rows.reduce((a, r) => a + Math.min(r.count, Math.max(0, correct[r.key] ?? 0)), 0);
    const score = wTot > 0 ? Math.round((wOk / wTot) * CALC_SECTION_MAX) : 0;
    return { key: g.bucket, correct: ok, total, score, cutoff, passed: score >= cutoff };
  });
  const total = sections.reduce((a, s) => a + s.score, 0);
  const max = CALC_SECTION_MAX * GROUPS.length;
  const failed = sections.filter((s) => !s.passed).map((s) => s.key);
  const passMark = totalCutoff(level);
  const passed = total >= passMark && failed.length === 0;
  return { sections, total, max, cutoff: passMark, passed, failed };
}

export function ScoreCalculator({ level }: { level: Level }) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [correct, setCorrect] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState(false);
  const result = useMemo(() => calcScores(correct, level), [correct, level]);
  /** Enter — дараагийн талбар. 19 талбарыг гараар бөглөхөд хулгана
      шаардлагагүй; утга нь focus дээр бүтнээр сонгогдоно. */
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const groupTitle = (b: PackBucket) => (b === "lang" ? t.n2Lang : b === "reading" ? t.n2Reading : t.n2Listening);
  const groupScore = (b: PackBucket) => result.sections.find((s) => s.key === b)?.score ?? 0;
  /* Бөглөсөн гэдэг нь утга оруулсан талбар — өөрөө бичсэн 0 ч тооцно. */
  const filled = CALC_ROWS.filter((r) => correct[r.key] !== undefined).length;

  const copy = async () => {
    const lines = [
      `JLPT ${level} — ${t.n2CalculatorTitle}`,
      ...result.sections.map((s) => `${groupTitle(s.key)}: ${s.score}/${CALC_SECTION_MAX} (${s.correct}/${s.total})`),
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
        <Chip tone="kin">{t.termCalculation}</Chip>
        <h3 className="text-heading font-extrabold">{t.n2CalculatorTitle}</h3>
        <Chip tone="sumi">{level} · N2</Chip>
      </div>
      <p className="mt-1 text-small font-semibold leading-relaxed text-sumi-700">{t.n2CalculatorScope}</p>
      <p className="mt-1 text-small leading-relaxed text-sumi-600">{t.n2CalculatorSub}</p>
      <p className="mt-1 text-caption leading-relaxed text-sumi-600">{t.n2StructureNote}</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {GROUPS.map((g) => (
          <div key={g.bucket} className="min-w-0 rounded-xl border border-sumi-900/8 bg-white/60 p-3">
            <p className="flex items-baseline justify-between gap-2 text-small font-extrabold text-sumi-800">
              {groupTitle(g.bucket)}
              <span className="font-mono text-caption font-bold tabnum text-sumi-600">{groupScore(g.bucket)}/{CALC_SECTION_MAX}</span>
            </p>
            <ul className="mt-2 space-y-1.5">
              {CALC_ROWS.filter((r) => r.bucket === g.bucket).map((r) => {
                const value = correct[r.key];
                const rowLabel = language === "en" ? r.en : r.mn;
                return (
                  <li key={r.key} className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 flex-1" title={`${r.label} — ${rowLabel}`}>
                      <span className="block truncate text-caption font-semibold text-sumi-700">{rowLabel}</span>
                      <span className="block truncate font-jp text-caption leading-tight text-sumi-600">({r.label})</span>
                    </span>
                    <span className="shrink-0 font-mono text-caption tabnum text-sumi-600">/{r.count}</span>
                    <input
                      type="number"
                      min={0}
                      max={r.count}
                      step={1}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label={`${rowLabel} (${r.label}) — ${t.n2CorrectCount}`}
                      value={value === undefined ? "" : String(value)}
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
                        const raw = e.target.value;
                        if (raw.trim() === "") {
                          setCorrect((s) => {
                            const next = { ...s };
                            delete next[r.key];
                            return next;
                          });
                          return;
                        }
                        const v = Math.max(0, Math.min(r.count, Math.floor(Number(raw) || 0)));
                        setCorrect((s) => ({ ...s, [r.key]: v }));
                      }}
                      className="h-11 w-16 shrink-0 rounded-lg border border-sumi-900/12 bg-white/80 px-2 text-center text-base font-semibold tabnum text-sumi-900 outline-none placeholder:text-sumi-400 focus:border-shu-400"
                    />
                  </li>
                );
              })}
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
              <p className="truncate text-caption font-bold text-sumi-600">{groupTitle(s.key)}</p>
              <p className="mt-0.5 font-mono text-lead font-extrabold tabnum">{s.score}<span className="text-caption font-bold text-sumi-600"> / {CALC_SECTION_MAX}</span></p>
              <p className="text-caption tabnum text-sumi-600">{t.n2Band} {band.low}–{band.high}</p>
              <p className="text-caption tabnum text-sumi-600">{t.n2CutoffSection(sectionCutoff(level))}</p>
            </div>
          );
        })}
        <div className={cn("min-w-0 rounded-xl border p-3",
          result.passed ? "border-matcha-400 bg-matcha-100/70" : "border-shu-300 bg-shu-100/60")}>
          <p className="truncate text-caption font-bold text-sumi-600">{t.n2CalcTotal(result.total, result.max)}</p>
          <p className="mt-0.5 font-mono text-lead font-extrabold tabnum">{result.total}</p>
          <p className={cn("text-small font-extrabold", result.passed ? "text-matcha-700" : "text-shu-700")}>
            {result.passed ? t.n2CalcPass : t.n2CalcFail}
          </p>
          <p className="text-caption text-sumi-600">{t.n2CutoffTotal(result.cutoff, result.max)}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => void copy()}>{copied ? t.n2Copied : t.n2Copy}</Button>
        <Button size="sm" variant="ghost" onClick={() => setCorrect({})}>{t.n2Reset}</Button>
        <span className="font-mono text-caption tabnum text-sumi-600">
          {t.n2Filled(filled, CALC_ROWS.length)}
        </span>
        <span className="w-full text-caption text-sumi-600 sm:ml-auto sm:w-auto">
          {t.n2EnterNext}
        </span>
      </div>
      <p className="mt-2 text-caption leading-relaxed text-sumi-600">{t.n2CalcNote}</p>
    </Card>
  );
}

export default ScoreCalculator;
