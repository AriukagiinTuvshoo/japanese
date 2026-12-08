/**
 * ЗОЧНЫ НӨӨЦИЙН САНУУЛГА — хэзээ, хэр олон удаа харуулахыг цэвэр логикоор.
 *
 * Зорилго: зөвхөн БОДИТ ахиц хуримтлагдсан зочинд (2+ өдрийн цуваа эсвэл
 * 10+ SRS карт) нэг удаа, тайван сануулга үзүүлэх. Дарахад 14 хоног
 * нуух — «ясан дээр гишгэх» мэдрэмж төрүүлэхгүй.
 */
export const GUEST_PROMPT_MIN_STREAK = 2;
export const GUEST_PROMPT_MIN_CARDS = 10;
export const GUEST_DISMISS_DAYS = 14;
export const GUEST_DISMISS_PREFIX = "nd:guest-backup:";

const DAY = 86_400_000;
export const guestDismissKey = (uid: string) => `${GUEST_DISMISS_PREFIX}${uid}`;

/** Зочин гэдэг нь cloud account-гүй локал uid (`local`). */
export const isGuestUid = (uid: string | null | undefined) => !uid || uid === "local";

export function readGuestDismissed(store: Pick<Storage, "getItem">, uid: string): number | null {
  try {
    const raw = store.getItem(guestDismissKey(uid));
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function markGuestDismissed(store: Pick<Storage, "setItem">, uid: string, now = Date.now()): number {
  try { store.setItem(guestDismissKey(uid), String(now)); } catch { /* private mode */ }
  return now;
}

/** Ахиц нь сануулга үзүүлэх босго хүрсэн эсэх. */
export function guestActivityMet(streak: number, cards: number): boolean {
  return Math.max(0, streak) >= GUEST_PROMPT_MIN_STREAK || Math.max(0, cards) >= GUEST_PROMPT_MIN_CARDS;
}

export function shouldShowGuestPrompt(opts: {
  isGuest: boolean;
  onboarded: boolean;
  streak: number;
  cards: number;
  dismissedAt: number | null;
  now?: number;
}): boolean {
  if (!opts.isGuest || !opts.onboarded) return false;
  if (!guestActivityMet(opts.streak, opts.cards)) return false;
  const now = opts.now ?? Date.now();
  if (opts.dismissedAt && now - opts.dismissedAt < GUEST_DISMISS_DAYS * DAY) return false;
  return true;
}
