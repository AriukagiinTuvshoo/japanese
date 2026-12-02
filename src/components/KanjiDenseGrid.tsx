import { useEffect, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import type { Kanji } from "../lib/types";
import { cardStage } from "../lib/srs";
import { ui } from "../lib/i18n";

interface Props {
  items: Kanji[];
  selected?: string;
  onSelect: (k: Kanji) => void;
  onOpen: (k: Kanji) => void;
}

/** Нягт ханзны grid — SRS төлөв, favorite, keyboard navigation-тай. */
export function KanjiDenseGrid({ items, selected, onSelect, onOpen }: Props) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const gridRef = useRef<HTMLDivElement | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [columns, setColumns] = useState(16);

  useEffect(() => {
    const measure = () => {
      const el = gridRef.current;
      if (!el) return;
      const count = getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length;
      if (count > 0) setColumns(count);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (observer && gridRef.current) observer.observe(gridRef.current);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [items.length]);

  const activeIndex = Math.max(0, items.findIndex((k) => k.k === selected));

  const move = (index: number) => {
    if (!items.length) return;
    const next = Math.max(0, Math.min(items.length - 1, index));
    buttons.current[next]?.focus();
    onSelect(items[next]);
  };

  return (
    <div
      ref={gridRef}
      role="group"
      aria-label={t.kanji}
      className="grid grid-cols-6 gap-1.5 min-[380px]:grid-cols-7 sm:grid-cols-12 sm:gap-2 lg:grid-cols-14 xl:grid-cols-[repeat(auto-fill,minmax(44px,1fr))]"
    >
      {items.map((k, index) => {
        const card = doc.srs[k.k];
        const stage = cardStage(card);
        const isSelected = selected === k.k;
        const favorite = doc.favorites.includes(k.k);
        const meaning = language === "en"
          ? (k.en.join(", ") || k.mn.join(", "))
          : (k.mn.join(", ") || k.en.join(", "));
        return (
          <button
            key={k.k}
            ref={(el) => { buttons.current[index] = el; }}
            type="button"
            tabIndex={index === activeIndex ? 0 : -1}
            aria-label={`${k.k}, ${k.lvl}, ${meaning}, ${t.strokesN(k.s ?? "?")}, ${language === "en" ? stage.en : stage.mn}${favorite ? ", favorite" : ""}`}
            aria-pressed={isSelected}
            title={`${k.k} · ${meaning}`}
            onClick={() => onSelect(k)}
            onDoubleClick={() => onOpen(k)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") { event.preventDefault(); move(index + 1); }
              else if (event.key === "ArrowLeft") { event.preventDefault(); move(index - 1); }
              else if (event.key === "ArrowDown") { event.preventDefault(); move(index + columns); }
              else if (event.key === "ArrowUp") { event.preventDefault(); move(index - columns); }
              else if (event.key === "Home") { event.preventDefault(); move(0); }
              else if (event.key === "End") { event.preventDefault(); move(items.length - 1); }
              else if (event.key === "Enter") { event.preventDefault(); onOpen(k); }
              else if (event.key === " ") { event.preventDefault(); onSelect(k); }
            }}
            className={cn(
              "relative grid aspect-square place-items-center rounded-lg border font-mincho text-heading font-bold leading-none transition sm:text-lead",
              isSelected
                ? "border-shu-400 bg-shu-50 text-sumi-900 ring-2 ring-shu-400/40"
                : "border-sumi-900/8 bg-white/65 text-sumi-800 hover:-translate-y-0.5 hover:border-shu-300 hover:bg-white",
            )}
          >
            {k.k}
            {favorite && <span className="absolute left-1 top-0.5 text-caption leading-none text-kin-500" aria-hidden>★</span>}
            <span
              aria-hidden
              className={cn(
                "absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full",
                stage.tone === "matcha" ? "bg-matcha-500"
                  : stage.tone === "ai" ? "bg-ai-500"
                    : stage.tone === "kin" ? "bg-kin-400" : "bg-sumi-300",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
