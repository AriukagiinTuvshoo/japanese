/**
 * 7 ХОНОГИЙН ХӨТӨЛБӨР — явцын цэвэр логик.
 * ------------------------------------------------------------------
 * Өдөр тус бүр нэг удаагийн гүйцэтгэлтэй; `passTargetPct`-д хүрвэл тэнцсэн.
 * Progress нь localStorage-д хадгалагдана (экспортод орохгүй, төхөөрөмжийн).
 */
import type { BootcampDayMeta } from "./examPack";

export const BOOTCAMP_KEY = "nd:n2bootcamp";

export interface DayRun {
  day: number;
  correct: number;
  total: number;
  at: number;
}

export interface BootcampState {
  runs: DayRun[];
}

export function dayPct(correct: number, total: number): number {
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}

export function dayPassed(meta: Pick<BootcampDayMeta, "passTargetPct">, correct: number, total: number): boolean {
  return total > 0 && dayPct(correct, total) >= meta.passTargetPct;
}

/** Хамгийн сүүлийн гүйцэтгэлээр өдөр тэнцсэн эсэхийг тодорхойлно. */
export function bootcampProgress(
  runs: DayRun[],
  days: Pick<BootcampDayMeta, "day" | "passTargetPct">[],
): { passed: number; total: number; best: Record<number, DayRun>; done: Set<number> } {
  const best: Record<number, DayRun> = {};
  for (const r of runs) {
    const prev = best[r.day];
    if (!prev || dayPct(r.correct, r.total) >= dayPct(prev.correct, prev.total)) best[r.day] = r;
  }
  const done = new Set<number>();
  for (const d of days) {
    const r = best[d.day];
    if (r && dayPassed(d, r.correct, r.total)) done.add(d.day);
  }
  return { passed: done.size, total: days.length, best, done };
}

/** Дараагийн хийх өдөр — эхний тэнцээгүй өдөр, бүгд тэнцсэн бол null. */
export function nextDay(
  runs: DayRun[],
  days: Pick<BootcampDayMeta, "day" | "passTargetPct">[],
): number | null {
  const { done } = bootcampProgress(runs, days);
  const next = [...days].sort((a, b) => a.day - b.day).find((d) => !done.has(d.day));
  return next ? next.day : null;
}

export function loadBootcamp(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage): BootcampState {
  if (!storage) return { runs: [] };
  try {
    const raw = storage.getItem(BOOTCAMP_KEY);
    if (!raw) return { runs: [] };
    const parsed = JSON.parse(raw) as BootcampState;
    const runs = Array.isArray(parsed.runs) ? parsed.runs.filter((r) =>
      r && Number.isInteger(r.day) && Number.isFinite(r.correct) && Number.isFinite(r.total)) : [];
    return { runs };
  } catch {
    return { runs: [] };
  }
}

export function saveRun(run: DayRun, storage: Pick<Storage, "getItem" | "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage): BootcampState {
  const state = loadBootcamp(storage);
  const runs = [...state.runs, run].slice(-50);
  if (storage) {
    try { storage.setItem(BOOTCAMP_KEY, JSON.stringify({ runs })); } catch { /* private mode */ }
  }
  return { runs };
}
