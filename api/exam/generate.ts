/**
 * POST /api/exam/generate — AI асуулт үүсгэх цор ганц endpoint.
 * ------------------------------------------------------------------
 * · API key зөвхөн серверт (GEMINI_API_KEY).
 * · Хүсэлтийн хэмжээ, тоо, төрөл хатуу хязгаарлагдсан.
 * · IP тус бүрээр богино хугацааны rate limit — хэтрэхэд 429.
 * · Өдрийн квот: хэрэглэгч бүр (`X-Client-Id`, байхгүй бол IP) болон
 *   бүх хэрэглэгч нийтэд асуултын тоогоор хязгаарлагдана (УБ цагаар).
 * · Алдааны мессежээр key/дотоод стек задруулахгүй.
 * · IP нь зөвхөн найдвартай proxy-оос ирсэн header-ээс уншина
 *   (`TRUSTED_PROXY_HOPS`, анхдагч 0 = XFF-д итгэхгүй).
 *
 * Vercel-ийн Node runtime (req, res) болон локал dev сервер хоёулаа
 * ижил signature-аар ажиллана.
 */

import { AI_LIMITS, normalizeAiRequest } from "../../src/lib/aiExam.ts";
import { generateAiExam } from "../../server/generate.ts";
import { clientIp } from "../../server/clientIp.ts";
import { createRateStore } from "../../server/rateLimitStore.ts";
import {
  clientQuotaId,
  createQuotaStore,
  dayKey,
  readQuotaConfig,
  secondsUntilNextDay,
} from "../../server/quota.ts";
import { sameOrigin } from "../../server/origin.ts";

/** Vercel/Node-ийн хамгийн бага хэрэгтэй интерфейс. */
interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}
interface ApiRes {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

const RULE = { limit: 8, windowMs: 10 * 60 * 1000 } as const;

/* Олон instance-тэй үед shared store, эс бөгөөс instance-local memory. */
const store = createRateStore();
const quotaStore = createQuotaStore();

function header(req: ApiReq, name: string): string {
  const v = req.headers[name] ?? req.headers[name.toLowerCase()];
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function requestIp(req: ApiReq): string {
  return clientIp({
    forwardedFor: req.headers["x-forwarded-for"] ?? req.headers["X-Forwarded-For"],
    realIp: req.headers["x-real-ip"] ?? req.headers["X-Real-IP"],
    remoteAddress: req.socket?.remoteAddress,
    trustedProxyHops: Number(process.env.TRUSTED_PROXY_HOPS ?? 0),
  });
}

function send(res: ApiRes, status: number, payload: unknown, extra: Record<string, string> = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.end(JSON.stringify(payload));
}

export default async function handler(req: ApiReq, res: ApiRes) {
  if ((req.method ?? "GET").toUpperCase() !== "POST") {
    return send(res, 405, { error: "Зөвхөн POST хүсэлт зөвшөөрөгдөнө." }, { Allow: "POST" });
  }
  /* Өөр сайтаас хийсэн дуудлагыг хориглоно (CSRF). */
  if (!sameOrigin(header(req, "origin"), header(req, "host"), header(req, "x-forwarded-host"))) {
    return send(res, 403, { error: "Өөр эх сурвалжаас хийсэн хүсэлт хориотой." });
  }

  const ip = requestIp(req);
  const verdict = await store.hit(ip, Date.now(), RULE);
  if (!verdict.allowed) {
    return send(
      res,
      429,
      { error: `Хэт олон хүсэлт. ${verdict.retryAfterSec} секундын дараа дахин оролдоно уу.`, code: "rate_limited" },
      { "Retry-After": String(verdict.retryAfterSec) },
    );
  }

  let raw: unknown = req.body;
  if (typeof raw === "string") {
    if (raw.length > AI_LIMITS.maxBodyBytes) {
      return send(res, 413, { error: "Хүсэлтийн хэмжээ хэт том." });
    }
    try {
      raw = JSON.parse(raw);
    } catch {
      return send(res, 400, { error: "Хүсэлтийн JSON буруу байна." });
    }
  }
  if (raw && typeof raw === "object" && JSON.stringify(raw).length > AI_LIMITS.maxBodyBytes) {
    return send(res, 413, { error: "Хүсэлтийн хэмжээ хэт том." });
  }

  const input = normalizeAiRequest(raw);
  if (!input) {
    return send(res, 400, { error: "Түвшин, хэсэг эсвэл асуултын тоо буруу байна." });
  }

  /* Өдрийн квот — Gemini дуудахаас ӨМНӨ тухайн хүсэлтийн асуултын тоогоор. */
  const now = Date.now();
  const limits = readQuotaConfig();
  const day = dayKey(now);
  const ttl = secondsUntilNextDay(now);
  const who = clientQuotaId(header(req, "x-client-id"), ip);

  const userVerdict = await quotaStore.consume(`user:${day}:${who}`, input.count, { limit: limits.userDaily, windowSec: ttl }, now);
  if (!userVerdict.allowed) {
    return send(
      res,
      429,
      {
        error: `Өнөөдрийн AI асуултын хязгаар (${limits.userDaily} асуулт) дууссан. Маргааш дахин оролдоно уу.`,
        code: "user_quota",
        limit: limits.userDaily,
        remaining: 0,
      },
      { "Retry-After": String(ttl) },
    );
  }

  const dailyVerdict = await quotaStore.consume(`daily:${day}`, input.count, { limit: limits.daily, windowSec: ttl }, now);
  if (!dailyVerdict.allowed) {
    return send(
      res,
      429,
      {
        error: "Өнөөдрийн AI асуултын нийт хязгаар дууссан. Маргааш дахин оролдоно уу.",
        code: "daily_quota",
        limit: limits.daily,
        remaining: 0,
      },
      { "Retry-After": String(ttl) },
    );
  }

  try {
    const out = await generateAiExam(input);
    if (!out.ok) return send(res, out.status, { error: out.message, code: out.code });
    return send(res, 200, {
      questions: out.questions,
      model: out.model,
      requested: out.requested,
      rejected: out.rejected,
      attempts: out.attempts,
      note: "AI үүсгэсэн асуулт — албан ёсны JLPT асуулт биш.",
    }, {
      "X-AI-Quota-User-Remaining": String(userVerdict.remaining),
      "X-AI-Quota-Daily-Remaining": String(dailyVerdict.remaining),
    });
  } catch {
    /* Дотоод деталь, URL, key хэзээ ч клиент рүү гарахгүй. */
    return send(res, 500, { error: "Серверийн алдаа гарлаа. Дараа дахин оролдоно уу.", code: "internal" });
  }
}
