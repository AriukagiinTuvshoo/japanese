/**
 * DEV-ONLY CONTENT REVIEW ENDPOINT.
 * ------------------------------------------------------------------
 * `npm run dev` үед л ажиллана:
 *   · `apply: "serve"` тул production build-д plugin огт орохгүй.
 *   · Зөвхөн loopback (127.0.0.1 / ::1) холболт хүлээж авна.
 *   · Шийдвэрийг `content/mn/golden-decisions.json`-д шууд бичнэ — copy-paste
 *     байхгүй. AI/precheck энд бичих боломжгүй; POST нь хүний үйлдлээр л
 *     ирнэ (`source: human-review-surface` сервер талд тавигдана).
 *
 * Endpoint-үүд (`/__content-review` дор):
 *   GET  /state     → golden items + decisions + precheck + summary
 *   POST /decision  → {id, status, mn?, reason?, note?}
 *   POST /undo      → сүүлийн шийдвэрийг буцаана
 *   GET  /health    → {ok, dev:true}
 */
import fs from "node:fs";
import path from "node:path";
import {
  itemStatus, loadDecisions, loadLiveVocab, readGolden, reviewSummary, setDecision, undoLastDecision,
  writeDecisions, PRECHECK_FILE, DECISIONS_FILE,
} from "../scripts/lib/golden-review.mjs";

const json = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
};

const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on("data", (chunk) => {
    size += chunk.length;
    if (size > 256 * 1024) { reject(new Error("too large")); req.destroy(); return; }
    chunks.push(chunk);
  });
  req.on("end", () => {
    try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
    catch { reject(new Error("invalid JSON")); }
  });
  req.on("error", reject);
});

const loopback = (req) => {
  const addr = req.socket?.remoteAddress ?? "";
  return addr === "" || /^(::1|::ffff:127\.0\.0\.1|127\.)/.test(addr);
};

function loadPrecheck(root) {
  const file = path.resolve(root, PRECHECK_FILE);
  if (!fs.existsSync(file)) return { items: {}, summary: null, generatedAt: null };
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { return { items: {}, summary: null, generatedAt: null }; }
}

function buildState(root) {
  const golden = readGolden(root);
  const live = loadLiveVocab(root);
  const decisions = loadDecisions(root);
  const precheck = loadPrecheck(root);
  const items = golden.items.map((entry) => {
    const item = live.get(entry.id) ?? null;
    const state = itemStatus(item, decisions);
    const hint = precheck.items?.[entry.id] ?? null;
    return {
      id: entry.id,
      w: item?.w ?? entry.w,
      r: item?.r ?? entry.r,
      lvl: item?.lvl ?? entry.lvl,
      en: item?.en ?? entry.en ?? [],
      currentMn: item?.currentMn ?? entry.currentMn,
      examples: (item?.examples ?? entry.examples ?? []).slice(0, 2),
      status: state.status,
      staleReason: state.reason ?? null,
      decision: state.decision ? {
        status: state.decision.status,
        mn: state.decision.mn,
        reason: state.decision.reason,
        note: state.decision.note,
        decidedAt: state.decision.decidedAt,
      } : null,
      flags: hint?.flags ?? [],
      suggestedMn: hint?.suggestedMn ?? null,
    };
  });
  return {
    dev: true,
    golden: { size: golden.items.length, createdAt: golden.createdAt ?? null },
    summary: reviewSummary(golden, live, decisions),
    precheck: { generatedAt: precheck.generatedAt ?? null, summary: precheck.summary ?? null },
    items,
  };
}

export function contentReviewPlugin(root = process.cwd()) {
  return {
    name: "nihongo-content-review-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__content-review", async (req, res, next) => {
        if (!loopback(req)) return json(res, 403, { error: "dev review endpoint: loopback only" });
        const url = new URL(req.url ?? "/", "http://localhost");
        const route = url.pathname.replace(/^\/__content-review/, "") || "/";
        try {
          if (route === "/health" && req.method === "GET") {
            return json(res, 200, { ok: true, dev: true, decisions: DECISIONS_FILE });
          }
          if (route === "/state" && req.method === "GET") {
            return json(res, 200, buildState(root));
          }
          if (route === "/decision" && req.method === "POST") {
            const body = await readBody(req);
            const golden = readGolden(root);
            const entry = golden.items.find((i) => i.id === body.id);
            if (!entry) return json(res, 404, { error: "golden item олдсонгүй" });
            const live = loadLiveVocab(root);
            const item = live.get(body.id);
            if (!item) return json(res, 409, { error: "эх контент олдсонгүй — hash бодож чадахгүй" });
            const store = loadDecisions(root);
            const next = setDecision(store, item, {
              status: body.status,
              mn: body.mn,
              reason: body.reason,
              note: body.note,
            });
            writeDecisions(root, next);
            const state = buildState(root);
            return json(res, 200, {
              ok: true,
              item: state.items.find((i) => i.id === body.id),
              summary: state.summary,
            });
          }
          if (route === "/undo" && req.method === "POST") {
            const { store, undone } = undoLastDecision(loadDecisions(root));
            if (!undone) return json(res, 409, { error: "буцаах шийдвэр байхгүй" });
            writeDecisions(root, store);
            const state = buildState(root);
            return json(res, 200, { ok: true, undone, item: state.items.find((i) => i.id === undone.id), summary: state.summary });
          }
          return json(res, 404, { error: "not found" });
        } catch (error) {
          return json(res, 400, { error: error instanceof Error ? error.message : "bad request" });
        }
      });
    },
  };
}
