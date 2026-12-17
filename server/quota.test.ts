import { describe, expect, it } from "vitest";
import {
  MemoryQuotaStore,
  QuotaStoreError,
  RedisQuotaStore,
  ResilientQuotaStore,
  clientQuotaId,
  createQuotaStore,
  dayKey,
  quotaStoreKind,
  readQuotaConfig,
  secondsUntilNextDay,
} from "./quota";

describe("MemoryQuotaStore", () => {
  it("allows up to the limit and denies the rest without consuming", async () => {
    const store = new MemoryQuotaStore();
    const rule = { limit: 10, windowSec: 600 };
    expect(await store.consume("u", 4, rule, 1000)).toEqual({ allowed: true, remaining: 6, limit: 10 });
    expect(await store.consume("u", 6, rule, 1000)).toEqual({ allowed: true, remaining: 0, limit: 10 });
    expect(await store.consume("u", 1, rule, 1000)).toEqual({ allowed: false, remaining: 0, limit: 10 });
  });

  it("keeps separate keys and resets after the window", async () => {
    const store = new MemoryQuotaStore();
    const rule = { limit: 5, windowSec: 10 };
    await store.consume("a", 5, rule, 1000);
    expect((await store.consume("a", 1, rule, 1000)).allowed).toBe(false);
    expect((await store.consume("b", 1, rule, 1000)).allowed).toBe(true);
    expect((await store.consume("a", 1, rule, 1000 + 10_000)).allowed).toBe(true);
  });
});

describe("RedisQuotaStore", () => {
  it("increments atomically through /multi-exec and decrements when over limit", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    let count = 0;
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "[]")) as unknown;
      calls.push({ url, body });
      if (url.endsWith("/multi-exec")) {
        const [cmd] = body as [string[], number][][];
        count += Number(cmd[2]);
        return new Response(JSON.stringify([{ result: count }, { result: 1 }]), { status: 200 });
      }
      const [name, , amount] = body as unknown as [string, string, number];
      if (name === "DECRBY") count -= amount;
      return new Response(JSON.stringify({ result: count }), { status: 200 });
    }) as unknown as typeof fetch;

    const store = new RedisQuotaStore({ url: "https://redis.example", token: "t", fetchImpl: fakeFetch });
    const rule = { limit: 10, windowSec: 60 };
    const ok = await store.consume("k", 6, rule, 0);
    expect(ok).toEqual({ allowed: true, remaining: 4, limit: 10 });
    const denied = await store.consume("k", 5, rule, 0);
    expect(denied).toEqual({ allowed: false, remaining: 0, limit: 10 });
    /* Хязгаар давсан хэсэг тоолуурт үлдэхгүй. */
    expect(count).toBe(6);
    expect(calls[calls.length - 1]?.body).toEqual(["DECRBY", "quota:k", 5]);
  });

  it("uses the configured namespace prefix", async () => {
    let sentUrl = "";
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      sentUrl = url;
      const body = JSON.parse(String(init?.body ?? "[]")) as [string, string][];
      expect(body).toEqual([["INCRBY", "prod:quota:user:1", 1], ["EXPIRE", "prod:quota:user:1", 60, "NX"]]);
      return new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 });
    }) as unknown as typeof fetch;
    const store = new RedisQuotaStore({ url: "https://redis.example/", token: "t", prefix: "prod:quota:", fetchImpl: fakeFetch });
    await store.consume("user:1", 1, { limit: 10, windowSec: 60 }, 0);
    expect(sentUrl).toBe("https://redis.example/multi-exec");
  });

  it("falls back to memory when the shared store fails", async () => {
    const failing = {
      consume: async () => {
        throw new QuotaStoreError("quota store: unavailable");
      },
    };
    const store = new ResilientQuotaStore(failing, new MemoryQuotaStore());
    expect((await store.consume("k", 1, { limit: 2, windowSec: 60 }, 0)).allowed).toBe(true);
  });
});

describe("quota config and helpers", () => {
  it("reads positive integer limits and falls back on bad values", () => {
    expect(readQuotaConfig({})).toEqual({ userDaily: 30, daily: 400 });
    expect(readQuotaConfig({ AI_USER_DAILY_QUESTION_LIMIT: "12", AI_DAILY_QUESTION_LIMIT: "50" })).toEqual({
      userDaily: 12,
      daily: 50,
    });
    expect(readQuotaConfig({ AI_USER_DAILY_QUESTION_LIMIT: "0", AI_DAILY_QUESTION_LIMIT: "abc" })).toEqual({
      userDaily: 30,
      daily: 400,
    });
  });

  it("selects the shared store only when Redis config is complete", () => {
    expect(quotaStoreKind({})).toBe("memory");
    expect(quotaStoreKind({ RATE_LIMIT_REDIS_URL: "https://r.example" })).toBe("memory");
    expect(quotaStoreKind({ RATE_LIMIT_REDIS_URL: "https://r.example", RATE_LIMIT_REDIS_TOKEN: "t" })).toBe("shared");
    expect(quotaStoreKind({ KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "t" })).toBe("shared");
    expect(quotaStoreKind({ UPSTASH_REDIS_REST_URL: "https://up.example", UPSTASH_REDIS_REST_TOKEN: "t" })).toBe("shared");
    expect(createQuotaStore({})).toBeInstanceOf(MemoryQuotaStore);
  });

  it("rolls the day at Ulaanbaatar midnight (UTC+8)", () => {
    /* 2026-12-17 15:59 UTC = 2026-12-17 23:59 UB; 16:00 UTC = 12-18 00:00 UB. */
    const late = Date.UTC(2026, 11, 17, 15, 59, 0);
    expect(dayKey(late)).toBe("2026-12-17");
    expect(secondsUntilNextDay(late)).toBe(60);
    const next = Date.UTC(2026, 11, 17, 16, 0, 0);
    expect(dayKey(next)).toBe("2026-12-18");
    expect(secondsUntilNextDay(next)).toBe(86_400);
  });

  it("uses a valid client id and otherwise falls back to the IP", () => {
    expect(clientQuotaId("abcDEF12-xyz", "1.2.3.4")).toBe("id:abcDEF12-xyz");
    expect(clientQuotaId("short", "1.2.3.4")).toBe("ip:1.2.3.4");
    expect(clientQuotaId("bad id with spaces!!", "1.2.3.4")).toBe("ip:1.2.3.4");
    expect(clientQuotaId(undefined, "")).toBe("ip:unknown");
  });
});
