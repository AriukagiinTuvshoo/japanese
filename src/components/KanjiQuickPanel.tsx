import { cn } from "../utils/cn";
import { href } from "../lib/router";
import { useStore } from "../lib/store";
import type { Kanji } from "../lib/types";
import { MQ_LABEL } from "../lib/text";
import { cardStage } from "../lib/srs";
import { glossLanguage } from "../lib/kanjiExplorer";
import { Button, Card, Chip, LevelBadge, SpeakButton } from "./ui";
import { ui } from "../lib/i18n";

/** Сонгосон ханзны шуурхай мэдээлэл — full detail руу орохгүй. */
export function KanjiQuickPanel({ k, onClose }: { k: Kanji; onClose: () => void }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const card = doc.srs[k.k];
  const stage = cardStage(card);
  const mq = MQ_LABEL[language][k.mq];
  const meaning = language === "en"
    ? (k.en.join(", ") || k.mn.join(", "))
    : (k.mn.join(", ") || k.en.join(", "));
  const favorite = doc.favorites.includes(k.k);

  return (
    <Card className="p-4 pb-5 sm:p-5 sm:pb-6">
      <div className="flex items-start gap-3">
        <span className="font-mincho text-[3.6rem] font-bold leading-none text-sumi-900">{k.k}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => actions.toggleFavorite(k.k)}
            aria-pressed={favorite}
            aria-label={t.favAdd}
            title={t.favAdd}
            className={cn("grid h-8 w-8 place-items-center rounded-lg border text-body-sm transition",
              favorite ? "border-kin-200 bg-kin-50 text-kin-500" : "border-sumi-900/10 bg-white/70 text-sumi-300 hover:text-kin-500")}
          >
            ★
          </button>
          <button type="button" onClick={onClose} aria-label={t.close} className="grid h-8 w-8 place-items-center rounded-lg bg-sumi-900/6 text-sumi-600 xl:hidden">
            ✕
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <LevelBadge level={k.lvl} size="sm" />
        <Chip tone={mq.tone}>{mq.text}</Chip>
        {k.g && <Chip tone="sumi">{t.joyouGrade(k.g)}</Chip>}
        {k.f && <Chip tone="sumi">{t.freqN(k.f)}</Chip>}
      </div>

      <h2 className="mt-3 text-subhead font-extrabold leading-snug text-sumi-900">{meaning}</h2>
      {language === "mn" && k.mn.length > 0 && <p className="mt-1 text-caption text-sumi-600">{t.enLabel} {k.en.join(", ")}</p>}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-caption font-bold uppercase tracking-[0.16em] text-sumi-600">{t.onLabel}</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {k.on.length ? k.on.map((r) => <Chip key={r} tone="shu" className="!text-caption">{r}</Chip>) : <span className="text-caption text-sumi-500">—</span>}
          </div>
        </div>
        <div>
          <p className="text-caption font-bold uppercase tracking-[0.16em] text-sumi-600">{t.kunLabel}</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {k.kun.length ? k.kun.map((r) => <Chip key={r} tone="ai" className="!text-caption">{r}</Chip>) : <span className="text-caption text-sumi-500">—</span>}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-sumi-700">
        <span className="font-bold text-sumi-900">{t.strokesN(k.s ?? "?")}</span>
        {k.rad && (
          <>
            <span aria-hidden className="text-sumi-400">·</span>
            <span>{t.radicalLabel} <span className="font-mincho text-small font-bold text-sumi-900">{k.rad}</span></span>
          </>
        )}
        <span aria-hidden className="text-sumi-400">·</span>
        <span>{t.srsStatus}: <span className={cn("font-bold",
          stage.tone === "matcha" ? "text-matcha-600" : stage.tone === "ai" ? "text-ai-600" : stage.tone === "kin" ? "text-kin-600" : "text-sumi-900")}>
          {language === "en" ? stage.en : stage.mn}
        </span></span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <SpeakButton text={k.k} rate={doc.profile.rate} lang={language} />
        {k.on[0] && <SpeakButton text={k.on[0]} rate={doc.profile.rate} lang={language} className="!w-auto !px-2.5" label={`🔊 ${k.on[0]}`} />}
        <Button size="sm" onClick={() => actions.grade(k.k, 2, { isNew: !card, level: k.lvl })}>
          {card ? t.reviewKanjiBtn : t.addSrsBtn}
        </Button>
      </div>

      <div className="mt-4 border-t border-sumi-900/10 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-caption font-extrabold text-sumi-800">{t.wordsWithTitle(k.k)}</p>
          <span className="rounded-full bg-sumi-900/6 px-1.5 py-0.5 font-mono text-caption font-bold text-sumi-700">{k.w.length}</span>
        </div>
        {k.w.length === 0 ? (
          <p className="mt-1.5 text-caption text-sumi-600">{t.noWords}</p>
        ) : (
          <div className="mt-2 space-y-2">
            {k.w.slice(0, 6).map((w) => {
              const gloss = (w.mn || w.en || "").trim();
              const source = glossLanguage(gloss);
              return (
                <div key={`${w.w}-${w.r}`} className="rounded-lg border border-sumi-900/8 bg-white/70 px-3 py-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-jp text-small font-bold text-sumi-900">{w.w}</span>
                    <span className="font-jp text-caption text-sumi-600">{w.r}</span>
                    <span className={cn("ml-auto shrink-0 rounded border px-1.5 py-0.5 font-mono text-[0.65rem] font-bold leading-none tracking-wide",
                      source === "en" ? "border-ai-200 bg-ai-50 text-ai-700"
                        : source === "mn" ? "border-sumi-900/12 bg-washi-100 text-sumi-700"
                          : "border-sumi-900/12 bg-white text-sumi-500")}>
                      {source === "en" ? "EN" : source === "mn" ? "MN" : "—"}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-caption leading-relaxed text-sumi-700">{gloss || "—"}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-sumi-900/8 pt-3 pb-1">
        <a href={href("kanji", k.k)} className="text-caption font-bold text-ai-600 underline underline-offset-4">{t.kanjiDetailLink}</a>
        <a href={href("write", k.k)} className="text-caption font-bold text-shu-600 underline underline-offset-4">{t.writeBtn}</a>
      </div>
    </Card>
  );
}
