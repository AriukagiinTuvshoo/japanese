/**
 * AI АСУУЛТЫН КВОТ — өдрийн нийт ба хэрэглэгчийн өдрийн хязгаар
 * ------------------------------------------------------------------
 * · Хэрэглэгч бүр өдөрт хэдэн асуулт үүсгэхийг `AI_USER_DAILY_QUESTION_LIMIT`
 *   (анхдагч 30), бүх хэрэглэгч нийтэд `AI_DAILY_QUESTION_LIMIT`
 *   (анхдагч 400) хязгаарлана. Хязгаарт асуултын тоо (`count`) орно.
 * · Өдөр нь Улаанбаатарын цагаар (UTC+8) 00:00-д шинэчлэгдэнэ.
 * · Хэрэглэгчийг хөтчийн өгсөн `X-Client-Id` (санамсаргүй ID) -ээр
 *   танина. Байхгүй/буруу бол IP-г хэрэглэгчийн түлхүүр болгоно.
 * · Shared store: `RATE_LIMIT_REDIS_URL` + `RATE_LIMIT_REDIS_TOKEN` (эсвэл
 *   Vercel Marketplace-ийн `KV_REST_API_URL` + `KV_REST_API_TOKEN`,
 *   `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) байвал бүх
 *   instance хуваалцана.
 *   Байхгүй бол instance-local memory — олон instance-тэй production-д
 *   хязгаар instance-ийн тоогоор үржинэ.
 * · Shared store унасан ч memory fallback ажиллана (fail-open биш).
 */

export interface QuotaRule {
  /** Зөвшөөрөх дээд тоо (асуултын тоо). */
  limit: number;
  /** Цонхны урт (секунд). */
  windowSec: number;
}

export interface QuotaVerdict {
  allowed: boolean;
  remaining: number;
  limit: number;
}

export interface QuotaStore {
  consume(key: string, amount: number, rule: QuotaRule, now: number): Promise<QuotaVerdict>;
}

/** Instance-local memory store — sliding биш, fixed window. */
export class MemoryQuotaStore implements QuotaStore {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  private readonly maxKeys: number;

  constructor(maxKeys = 5000) {
    this.maxKeys = maxKeys;
  }

  get size(): number {
    return this.buckets.size;
  }

  async consume(key: string, amount: number, rule: QuotaRule, now: number): Promise<QuotaVerdict> {
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + Math.max(1, rule.windowSec) * 1000 };
      this.buckets.set(key, bucket);
    }
    if (bucket.count + amount > rule.limit) {
      return { allowed: false, remaining: Math.max(0, rule.limit - bucket.count), limit: rule.limit };
    }
    bucket.count += amount;
    if (this.buckets.size > this.maxKeys) this.prune(now);
    return { allowed: true, remaining: Math.max(0, rule.limit - bucket.count), limit: rule.limit };
  }

  private prune(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

export class QuotaStoreError extends Error {
  constructor(message: string) {
    /* Токен, URL мессежид хэзээ ч орохгүй. */
    super(message);
    this.name = "QuotaStoreError";
  }
}

export interface QuotaRedisConfig {
  url: string;
  token: string;
  prefix?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

type RestEntry = { result?: unknown; error?: unknown };
type RedisCommand = (string | number)[];

/**
 * Upstash-compatible Redis REST дээр суурилсан shared store.
 * `INCRBY` + `EXPIRE ... NX` нэг `/multi-exec` transaction-д явна.
 * Хязгаар давбал `DECRBY`-ээр буцаана — тоолуур үлдэхгүй.
 */
export class RedisQuotaStore implements QuotaStore {
  private readonly url: string;
  private readonly token: string;
  private readonly prefix: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(cfg: QuotaRedisConfig) {
    this.url = cfg.url.replace(/\/+$/, "");
    this.token = cfg.token;
    this.prefix = cfg.prefix ?? "quota:";
    this.fetchImpl = cfg.fetchImpl ?? fetch;
    this.timeoutMs = cfg.timeoutMs ?? 1500;
  }

  async consume(key: string, amount: number, rule: QuotaRule, _now: number): Promise<QuotaVerdict> {
    const storeKey = `${this.prefix}${key}`;
    const windowSec = Math.max(1, Math.ceil(rule.windowSec));

    const [incrEntry, expireEntry] = await this.transaction([
      ["INCRBY", storeKey, amount],
      ["EXPIRE", storeKey, windowSec, "NX"],
    ]);

    const count = toNumber(incrEntry, "invalid counter");
    if (expireEntry?.error && count === amount) {
      /* Хуучин Redis `NX` дэмжихгүй бол эхний хүсэлтэд TTL тавина. */
      await this.command(["EXPIRE", storeKey, windowSec]);
    }

    if (count > rule.limit) {
      await this.command(["DECRBY", storeKey, amount]).catch(() => undefined);
      return { allowed: false, remaining: 0, limit: rule.limit };
    }
    return { allowed: true, remaining: Math.max(0, rule.limit - count), limit: rule.limit };
  }

  private async transaction(args: RedisCommand[]): Promise<RestEntry[]> {
    const data = await this.request("/multi-exec", args);
    if (!Array.isArray(data)) throw new QuotaStoreError("quota store: invalid transaction response");
    return data as RestEntry[];
  }

  private async command(args: RedisCommand): Promise<unknown> {
    const data = (await this.request("", args)) as RestEntry | null;
    if (!data || typeof data !== "object") throw new QuotaStoreError("quota store: invalid response");
    if (data.error) throw new QuotaStoreError("quota store: command failed");
    return data.result;
  }

  private async request(path: string, body: unknown): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    (timer as unknown as { unref?: () => void }).unref?.();
    try {
      const res = await this.fetchImpl(`${this.url}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) throw new QuotaStoreError(`quota store: http ${res.status}`);
      return (await res.json()) as unknown;
    } catch (err) {
      if (err instanceof QuotaStoreError) throw err;
      throw new QuotaStoreError("quota store: unavailable");
    } finally {
      clearTimeout(timer);
    }
  }
}

function toNumber(entry: RestEntry | undefined, failure: string): number {
  if (!entry || entry.error) throw new QuotaStoreError(`quota store: ${failure}`);
  const n = Number(entry.result);
  if (!Number.isFinite(n)) throw new QuotaStoreError(`quota store: ${failure}`);
  return n;
}

/** Shared store унасан ч instance-local хязгаарыг хадгална. */
export class ResilientQuotaStore implements QuotaStore {
  private readonly primary: QuotaStore;
  private readonly fallback: QuotaStore;

  constructor(primary: QuotaStore, fallback: QuotaStore) {
    this.primary = primary;
    this.fallback = fallback;
  }

  async consume(key: string, amount: number, rule: QuotaRule, now: number): Promise<QuotaVerdict> {
    try {
      return await this.primary.consume(key, amount, rule, now);
    } catch {
      return this.fallback.consume(key, amount, rule, now);
    }
  }
}

export interface QuotaEnv {
  AI_DAILY_QUESTION_LIMIT?: string;
  AI_USER_DAILY_QUESTION_LIMIT?: string;
  RATE_LIMIT_REDIS_URL?: string;
  RATE_LIMIT_REDIS_TOKEN?: string;
  RATE_LIMIT_REDIS_PREFIX?: string;
  /* Vercel Marketplace (Upstash for Redis) стандарт нэрс. */
  KV_REST_API_URL?: string;
  KV_REST_API_TOKEN?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

export const QUOTA_DEFAULTS = {
  userDaily: 30,
  daily: 400,
} as const;

function positiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export interface QuotaConfig {
  /** Нэг хэрэглэгчийн өдрийн дээд асуулт. */
  userDaily: number;
  /** Бүх хэрэглэгчийн нийт өдрийн дээд асуулт. */
  daily: number;
}

export function readQuotaConfig(env: QuotaEnv = process.env): QuotaConfig {
  return {
    userDaily: positiveInt(env.AI_USER_DAILY_QUESTION_LIMIT, QUOTA_DEFAULTS.userDaily),
    daily: positiveInt(env.AI_DAILY_QUESTION_LIMIT, QUOTA_DEFAULTS.daily),
  };
}

function redisConfig(env: QuotaEnv): { url: string; token: string; prefix: string } | null {
  const url = (env.RATE_LIMIT_REDIS_URL ?? env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL ?? "").trim();
  const token = (env.RATE_LIMIT_REDIS_TOKEN ?? env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN ?? "").trim();
  if (!url || !token) return null;
  const raw = env.RATE_LIMIT_REDIS_PREFIX?.trim();
  const base = raw ? `${raw.replace(/:+$/, "")}:` : "";
  return { url, token, prefix: `${base}quota:` };
}

export function createQuotaStore(env: QuotaEnv = process.env): QuotaStore {
  const cfg = redisConfig(env);
  if (!cfg) return new MemoryQuotaStore();
  return new ResilientQuotaStore(
    new RedisQuotaStore({ url: cfg.url, token: cfg.token, prefix: cfg.prefix }),
    new MemoryQuotaStore(),
  );
}

/** Одоогийн горим — health/оношилгоонд (нууц утга агуулахгүй). */
export function quotaStoreKind(env: QuotaEnv = process.env): "shared" | "memory" {
  return redisConfig(env) ? "shared" : "memory";
}

/** Улаанбаатарын цаг (UTC+8). */
export const UB_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Өдрийн түлхүүр — Улаанбаатарын цагаар `YYYY-MM-DD`. */
export function dayKey(now: number): string {
  return new Date(now + UB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Дараагийн Улаанбаатарын 00:00 хүртэл хэдэн секунд үлдсэн. */
export function secondsUntilNextDay(now: number): number {
  const shifted = now + UB_OFFSET_MS;
  const nextDayStart = (Math.floor(shifted / DAY_MS) + 1) * DAY_MS;
  return Math.max(1, Math.ceil((nextDayStart - shifted) / 1000));
}

/**
 * Хэрэглэгчийн квотын түлхүүр. `X-Client-Id` нь 8–64 тэмдэгтийн
 * `[A-Za-z0-9_-]` бол түүнийг, үгүй бол IP-г ашиглана (хоосон түлхүүр
 * хэзээ ч үүсэхгүй).
 */
export function clientQuotaId(raw: string | null | undefined, ip: string): string {
  const id = typeof raw === "string" ? raw.trim() : "";
  return /^[A-Za-z0-9_-]{8,64}$/.test(id) ? `id:${id}` : `ip:${ip || "unknown"}`;
}
