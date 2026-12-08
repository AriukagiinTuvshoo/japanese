import { describe, expect, it } from "vitest";
import {
  GUEST_DISMISS_DAYS, guestActivityMet, guestDismissKey, isGuestUid, markGuestDismissed,
  readGuestDismissed, shouldShowGuestPrompt,
} from "./guestPrompt";

class MemoryStorage {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
}

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

describe("guestActivityMet", () => {
  it("2 өдөр эсвэл 10 карт — аль нэг нь хүрэхэд", () => {
    expect(guestActivityMet(1, 9)).toBe(false);
    expect(guestActivityMet(2, 0)).toBe(true);
    expect(guestActivityMet(0, 10)).toBe(true);
    expect(guestActivityMet(-5, -1)).toBe(false);
  });
});

describe("shouldShowGuestPrompt", () => {
  const base = { isGuest: true, onboarded: true, streak: 2, cards: 0, dismissedAt: null };

  it("зочин + босго хүрсэн + саяхан хаагаагүй үед л", () => {
    expect(shouldShowGuestPrompt({ ...base, now: NOW })).toBe(true);
    expect(shouldShowGuestPrompt({ ...base, isGuest: false, now: NOW })).toBe(false);
    expect(shouldShowGuestPrompt({ ...base, onboarded: false, now: NOW })).toBe(false);
    expect(shouldShowGuestPrompt({ ...base, streak: 1, cards: 9, now: NOW })).toBe(false);
  });

  it("14 хоногийн дотор хаасан бол дахин харуулахгүй", () => {
    expect(shouldShowGuestPrompt({ ...base, dismissedAt: NOW - 2 * DAY, now: NOW })).toBe(false);
    expect(shouldShowGuestPrompt({ ...base, dismissedAt: NOW - (GUEST_DISMISS_DAYS + 1) * DAY, now: NOW })).toBe(true);
  });
});

describe("dismiss storage", () => {
  it("uid тус бүрээр хадгалж, уншина", () => {
    const store = new MemoryStorage();
    expect(readGuestDismissed(store, "local")).toBeNull();
    markGuestDismissed(store, "local", NOW);
    expect(readGuestDismissed(store, "local")).toBe(NOW);
    expect(store.map.has(guestDismissKey("local"))).toBe(true);
    expect(readGuestDismissed(store, "other")).toBeNull();
  });

  it("guest uid-г зөв таньж, эвдэрсэн утгыг үл тоомсорлоно", () => {
    expect(isGuestUid("local")).toBe(true);
    expect(isGuestUid(null)).toBe(true);
    expect(isGuestUid("user-123")).toBe(false);
    const store = new MemoryStorage();
    store.setItem(guestDismissKey("local"), "not-a-number");
    expect(readGuestDismissed(store, "local")).toBeNull();
  });
});
