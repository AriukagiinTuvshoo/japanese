/** Серверийн health polling — backend идэвхгүй үед огт ажиллахгүй. */

export const HEALTH_POLL_INTERVAL_MS = 60_000;

/**
 * `enabled=false` үед health шалгалт ч, interval ч үүсгэхгүй.
 * `enabled=true` үед нэн даруй нэг шалгаж, дараа нь interval-аар давтана.
 */
export function startHealthPolling(
  enabled: boolean,
  check: () => void | Promise<void>,
  intervalMs = HEALTH_POLL_INTERVAL_MS,
): () => void {
  if (!enabled) return () => {};

  let stopped = false;
  const tick = () => {
    if (stopped) return;
    try {
      const result = check();
      /* Health алдаа app-ийн initialization-ыг унагах ёсгүй. */
      if (result && typeof (result as Promise<void>).catch === "function") {
        void (result as Promise<void>).catch(() => {});
      }
    } catch {
      /* health failure is non-fatal */
    }
  };

  tick();
  const timer = setInterval(tick, intervalMs);
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
  };
}
