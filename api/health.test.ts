import { describe, expect, it } from "vitest";
import handler from "./health";

function call(method: string, env: Record<string, string | undefined> = {}) {
  const saved: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(env)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const res = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    setHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = value;
    },
    end() {
      /* no-op */
    },
  };
  let body = "";
  const origEnd = res.end.bind(res);
  res.end = ((b?: string) => {
    body = b ?? "";
    origEnd();
  }) as typeof res.end;
  try {
    handler({ method, headers: {} }, res as never);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
  return { res, body: body ? (JSON.parse(body) as Record<string, unknown>) : {} };
}

describe("GET /api/health", () => {
  it("returns 200 with config status and never leaks the key", () => {
    const { res, body } = call("GET", { GEMINI_API_KEY: "secret-key-value", AI_DAILY_QUESTION_LIMIT: "77" });
    expect(res.statusCode).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.ai).toBe("configured");
    expect(body.rateStore).toBe("memory");
    expect((body.quota as Record<string, unknown>).dailyQuestionLimit).toBe(77);
    expect(JSON.stringify(body)).not.toContain("secret-key-value");
  });

  it("reports a missing key without failing", () => {
    const { res, body } = call("GET", { GEMINI_API_KEY: undefined });
    expect(res.statusCode).toBe(200);
    expect(body.ai).toBe("missing");
  });

  it("rejects non-GET methods", () => {
    const { res } = call("POST");
    expect(res.statusCode).toBe(405);
  });
});
