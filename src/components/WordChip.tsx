/**
 * ҮГИЙН ЧИП — уншилт/сонсголын glossary-д 1 дарлтаар SRS.
 * Дархад JP бичээс, уншлага (кана бол нуугдана), JLPT badge, MN утга болон
 * `+ SRS-д нэмэх` → `✓ SRS-д орсон` товч гарна. Карт байвал дахин нэмэхгүй.
 */
import { useEffect, useState } from "react";
import { cn } from "../utils/cn";
import { href } from "../lib/router";
import { useStore } from "../lib/store";
import { loadSearchIndex } from "../lib/data";
import { needsReading } from "../lib/text";
import type { Level } from "../lib/types";
import { Button, LevelBadge, SpeakButton } from "./ui";
import { ui } from "../lib/i18n";

export interface WordRef {
  id?: string;
  w: string;
  r: string;
  mn: string;
  lvl?: Level | string;
  /** Phase 2 gate — үг хүнээр батлагдсан эсэх (сонсголын хичээлд). */
  approved?: boolean;
}

export function WordChip({ word, showGate = false }: { word: WordRef; showGate?: boolean }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [open, setOpen] = useState(false);
  const [resolvedId, setResolvedId] = useState<string | null>(word.id ?? null);
  const level = (word.lvl as Level) ?? "N5";
  const reading = word.r && needsReading(word.w) ? word.r : "";

  /* Уншилтын glossary-д vocab id байхгүй — хайлтын индексээс нэг удаа олно.
     Ингэснээр SRS карт нь Review/статистиктай ижил id-тай болно. */
  useEffect(() => {
    if (word.id) return;
    let alive = true;
    loadSearchIndex()
      .then((idx) => {
        const hit = idx.v.find((row) => row[0] === word.w);
        if (alive && hit) setResolvedId(hit[5]);
      })
      .catch(() => { /* индексгүй бол SRS товч идэвхгүй */ });
    return () => { alive = false; };
  }, [word.id, word.w]);

  const id = resolvedId ?? word.w;
  const inSrs = !!doc.srs[id];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          "flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition",
          open ? "border-ai-400 bg-ai-50" : "border-sumi-900/10 bg-white/70 hover:border-ai-300 hover:bg-white",
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="font-jp text-body font-bold text-sumi-900">{word.w}</span>
            {reading && <span className="truncate font-jp text-caption text-sumi-400">{reading}</span>}
          </span>
          <span className="mt-0.5 block truncate text-small text-sumi-600">{word.mn}</span>
        </span>
        {showGate && (
          <span
            title={word.approved ? t.wcApproved : t.wcPending}
            className={cn("h-2 w-2 shrink-0 rounded-full", word.approved ? "bg-matcha-500" : "bg-sumi-300")}
          />
        )}
        <span className={cn("shrink-0 text-caption font-bold", inSrs ? "text-matcha-600" : "text-sumi-400")}>
          {inSrs ? "✓" : "+"}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl border border-sumi-900/10 bg-white p-3 shadow-float">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-jp text-heading font-bold leading-none">{word.w}</p>
              {reading && <p className="mt-1 font-jp text-caption text-sumi-500">{reading}</p>}
              <p className="mt-1.5 text-body-sm font-bold text-sumi-800">{word.mn}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <LevelBadge level={level} size="sm" />
              <SpeakButton text={word.w} lang={language} className="!h-8 !w-8" />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={inSrs ? "soft" : "primary"}
              onClick={() => actions.queueSrs(id, level)}
              disabled={inSrs || !resolvedId}
            >
              {inSrs ? t.srsIn : `+ ${t.srsAdd}`}
            </Button>
            <a
              href={href("vocab", id)}
              className="inline-flex min-h-8 items-center rounded-lg border border-sumi-900/15 px-3 text-small font-bold text-sumi-700"
            >
              {t.detailsLink2}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
