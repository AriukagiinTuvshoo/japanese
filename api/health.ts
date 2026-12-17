/**
 * GET /api/health — сервисийн амьд байдал ба тохиргооны товч мэдээлэл.
 * ------------------------------------------------------------------
 * Нууц утга (key, token, URL) хэзээ ч буцаахгүй. Зөвхөн «тохируулагдсан
 * эсэх» ба квотын одоогийн хязгаарыг хэлнэ.
 */

import { rateStoreKind } from "../server/rateLimitStore.ts";
import { QUOTA_DEFAULTS, quotaStoreKind, readQuotaConfig } from "../server/quota.ts";

interface ApiReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}
interface ApiRes {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

function send(res: ApiRes, status: number, payload: unknown, extra: Record<string, string> = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.end(JSON.stringify(payload));
}

export default function handler(req: ApiReq, res: ApiRes) {
  const method = (req.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return send(res, 405, { error: "Зөвхөн GET хүсэлт зөвшөөрөгдөнө." }, { Allow: "GET, HEAD" });
  }

  const quota = readQuotaConfig();
  return send(res, 200, {
    ok: true,
    version: "3.0.0",
    ai: process.env.GEMINI_API_KEY ? "configured" : "missing",
    rateStore: rateStoreKind(),
    quota: {
      dailyQuestionLimit: quota.daily,
      userDailyQuestionLimit: quota.userDaily,
      store: quotaStoreKind(),
      defaults: { ...QUOTA_DEFAULTS },
    },
  });
}
