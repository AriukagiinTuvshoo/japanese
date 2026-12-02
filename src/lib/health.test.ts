import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_BACKEND_AVAILABLE } from "./api";
import { HEALTH_POLL_INTERVAL_MS, startHealthPolling } from "./health";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("health polling", () => {
  it("is disabled while the account backend is intentionally unavailable", () => {
    expect(ACCOUNT_BACKEND_AVAILABLE).toBe(false);
  });

  it("does not check or schedule anything when disabled", async () => {
    vi.useFakeTimers();
    const check = vi.fn();
    const stop = startHealthPolling(false, check);

    expect(check).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(HEALTH_POLL_INTERVAL_MS * 3);
    expect(check).not.toHaveBeenCalled();
    stop();
  });

  it("checks immediately and then on the interval when enabled", async () => {
    vi.useFakeTimers();
    const check = vi.fn(async () => {});
    const stop = startHealthPolling(true, check);

    expect(check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(HEALTH_POLL_INTERVAL_MS);
    expect(check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(HEALTH_POLL_INTERVAL_MS);
    expect(check).toHaveBeenCalledTimes(3);
    stop();
  });

  it("stops the interval after cleanup", async () => {
    vi.useFakeTimers();
    const check = vi.fn(async () => {});
    const stop = startHealthPolling(true, check);
    stop();

    await vi.advanceTimersByTimeAsync(HEALTH_POLL_INTERVAL_MS * 2);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("contains synchronous and asynchronous health failures", async () => {
    vi.useFakeTimers();
    const syncFailure = vi.fn(() => { throw new Error("down"); });
    expect(() => startHealthPolling(true, syncFailure)).not.toThrow();
    expect(syncFailure).toHaveBeenCalledTimes(1);

    const asyncFailure = vi.fn(async () => { throw new Error("down"); });
    const stop = startHealthPolling(true, asyncFailure);
    await Promise.resolve();
    expect(asyncFailure).toHaveBeenCalledTimes(1);
    stop();
  });
});
