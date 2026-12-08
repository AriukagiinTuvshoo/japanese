/**
 * ЗОЧИНД ЗОРИУЛСАН НӨӨЦИЙН САНУУЛГА.
 * Зөвхөн бодит ахиц (2+ өдөр эсвэл 10+ карт) хуримтлагдсан зочинд харагдана.
 * 1 дарлтаар JSON татах + бүртгэл рүү шилжих; × дарвал 14 хоног нуугдана.
 */
import { useState } from "react";
import { href } from "../lib/router";
import { useStore } from "../lib/store";
import { backupFilename, downloadJson } from "../lib/download";
import {
  isGuestUid, markGuestDismissed, readGuestDismissed, shouldShowGuestPrompt,
} from "../lib/guestPrompt";
import { Button } from "./ui";

export function GuestBackupBanner() {
  const { doc, uid, streak, actions } = useStore();
  const [dismissedAt, setDismissedAt] = useState<number | null>(() => readGuestDismissed(localStorage, uid));
  const [saved, setSaved] = useState(false);

  const show = shouldShowGuestPrompt({
    isGuest: isGuestUid(uid),
    onboarded: doc.profile.onboarded,
    streak,
    cards: Object.keys(doc.srs).length,
    dismissedAt,
  });
  if (!show) return null;

  const cards = Object.keys(doc.srs).length;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-ai-100 bg-ai-50/70 px-4 py-3">
      <div className="min-w-0 flex-1 basis-full sm:basis-auto">
        <p className="text-body-sm font-extrabold text-ai-700">Ахицаа алдахгүйн тулд нөөцөл</p>
        <p className="mt-0.5 text-caption leading-relaxed text-sumi-600">
          Зочин хэрэглэгчийн {cards.toLocaleString()} карт, {doc.xp.toLocaleString()} оноо зөвхөн энэ хөтчид байна.
          JSON нөөц татаж эсвэл бүртгэл үүсгэж синхрончил.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            downloadJson(backupFilename(), actions.exportJSON());
            setSaved(true);
          }}
        >
          {saved ? "✓ Нөөц татагдсан" : "⬇ JSON нөөц татах"}
        </Button>
        <a
          href={href("account")}
          className="inline-flex min-h-11 items-center rounded-lg border border-ai-200 bg-white px-3 text-small font-bold text-ai-700 sm:min-h-0 sm:py-1.5"
        >
          Бүртгэл үүсгэх →
        </a>
        <button
          type="button"
          aria-label="Сануулгыг 14 хоног нуух"
          onClick={() => setDismissedAt(markGuestDismissed(localStorage, uid))}
          className="grid h-11 w-11 place-items-center rounded-lg text-sumi-500 hover:bg-white/70"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
