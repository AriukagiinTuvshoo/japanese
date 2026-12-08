/**
 * DEV-ONLY: Golden Set хүний хяналтын гадаргуу (`#/dev/review`).
 *
 * Production bundle-д орохгүй: `src/App.tsx` дээр `import.meta.env.DEV` guard-тай
 * lazy import, мөн энэ компонент өөрөө DEV биш бол null буцаана. Шийдвэр нь
 * `vite-plugins/content-review.mjs` (apply:"serve") middleware-ээр
 * `content/mn/golden-decisions.json`-д шууд бичигдэнэ.
 *
 * Keyboard: A approve · E edit · Ctrl/Cmd+Enter save · R reject (+1–4) ·
 *           J/↓ next · K/↑ prev · U undo · Esc close.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const API = "/__content-review";
const REASONS = ["орчуулга буруу", "жишээ муу", "түвшин зөрүүтэй", "бусдын саналтай зөрчилдөж байна"] as const;
const STATUS_LABEL: Record<string, string> = {
  approved: "Зөвшөөрсөн",
  edited: "Засварласан",
  rejected: "Татгалзсан",
  pending: "Хүлээж буй",
  stale: "Хуучирсан",
};

interface Example { ja: string; mn: string | null }
interface Flag { code: string; severity: "high" | "medium" | "low"; reason: string }
interface Item {
  id: string;
  w: string;
  r: string;
  lvl: string;
  en: string[];
  currentMn: string;
  examples: Example[];
  status: string;
  staleReason: string | null;
  decision: { status: string; mn: string | null; reason: string | null; decidedAt: string } | null;
  flags: Flag[];
  suggestedMn: string | null;
}
interface Summary {
  total: number; approved: number; edited: number; rejected: number; pending: number; stale: number;
  reviewed: number; valid: number; remainingForApproval: number; readyForTts: boolean;
}
interface State {
  golden: { size: number; createdAt: string | null };
  summary: Summary;
  precheck: { generatedAt: string | null; summary: { flagged: number; byCode: Record<string, number> } | null };
  items: Item[];
}

type Filter = "all" | "pending" | "flagged";

const severityTone: Record<string, string> = {
  high: "border-shu-200 bg-shu-50 text-shu-700",
  medium: "border-kin-400/40 bg-kin-50 text-sumi-800",
  low: "border-sumi-300/60 bg-washi-100 text-sumi-600",
};

export default function DevReview() {
  const [data, setData] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const editRef = useRef<HTMLTextAreaElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API}/state`, { cache: "no-store" });
      if (!res.ok) throw new Error(`state ${res.status}`);
      const next = (await res.json()) as State;
      setData(next);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "state уншиж чадсангүй");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    if (!data) return [] as Item[];
    if (filter === "pending") return data.items.filter((i) => i.status === "pending" || i.status === "stale");
    if (filter === "flagged") return data.items.filter((i) => i.flags.length > 0);
    return data.items;
  }, [data, filter]);

  const current = filtered[Math.min(index, Math.max(0, filtered.length - 1))] ?? null;

  useEffect(() => {
    if (index > filtered.length - 1) setIndex(Math.max(0, filtered.length - 1));
  }, [filtered.length, index]);

  useEffect(() => { setEditing(false); setRejectOpen(false); }, [current?.id, filter]);
  useEffect(() => { if (editing) editRef.current?.focus(); }, [editing]);

  const flash = useCallback((text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice((n) => (n === text ? null : n)), 2200);
  }, []);

  const move = useCallback((delta: number) => {
    setIndex((i) => Math.min(Math.max(0, i + delta), Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  const decide = useCallback(async (status: "approved" | "edited" | "rejected", mn?: string, reason?: string) => {
    if (!current || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${API}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: current.id, status, mn, reason }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? `decision ${res.status}`);
      await load();
      setEditing(false);
      setRejectOpen(false);
      flash(`${current.w} — ${STATUS_LABEL[status]} тэмдэглэгдлээ`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "шийдвэр хадгалагдсангүй");
    } finally {
      setBusy(false);
    }
  }, [busy, current, flash, load]);

  const undo = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${API}/undo`, { method: "POST" });
      const body = (await res.json()) as { error?: string; undone?: { id: string } };
      if (!res.ok) throw new Error(body.error ?? `undo ${res.status}`);
      await load();
      flash("Сүүлийн шийдвэр буцлаа");
    } catch (e) {
      setError(e instanceof Error ? e.message : "undo амжилтгүй");
    } finally {
      setBusy(false);
    }
  }, [busy, flash, load]);

  const startEdit = useCallback(() => {
    if (!current) return;
    setDraft(current.decision?.mn ?? current.currentMn);
    setEditing(true);
    setRejectOpen(false);
  }, [current]);

  const saveEdit = useCallback(() => {
    if (!current || !draft.trim()) return;
    if (draft.trim() === current.currentMn.trim()) {
      // Утга өөрчлөгдөөгүй бол edited биш — шударгаар approved.
      void decide("approved");
      return;
    }
    void decide("edited", draft.trim());
  }, [current, decide, draft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT";
      if (typing) {
        if (editing && e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveEdit(); }
        if (e.key === "Escape") { e.preventDefault(); setEditing(false); editRef.current?.blur(); }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (rejectOpen && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        void decide("rejected", undefined, REASONS[Number(e.key) - 1]);
        return;
      }
      switch (e.key) {
        case "a": case "A": e.preventDefault(); void decide("approved"); break;
        case "e": case "E": e.preventDefault(); startEdit(); break;
        case "r": case "R": e.preventDefault(); setRejectOpen((v) => !v); setEditing(false); break;
        case "j": case "J": case "ArrowDown": e.preventDefault(); move(1); break;
        case "k": case "K": case "ArrowUp": e.preventDefault(); move(-1); break;
        case "u": case "U": e.preventDefault(); void undo(); break;
        case "Escape": setRejectOpen(false); setEditing(false); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, editing, move, rejectOpen, saveEdit, startEdit, undo]);

  if (!import.meta.env.DEV) return null;

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-lead font-extrabold">Golden Set хяналт</h1>
        {error ? (
          <p className="mt-4 rounded-2xl border border-shu-200 bg-shu-50 p-4 text-body-sm text-shu-700">
            Dev review endpoint ажиллахгүй байна: {error}. `npm run dev`-ээр эхлүүлсэн эсэхээ шалгана уу.
          </p>
        ) : (
          <p className="mt-4 font-mono text-small text-sumi-500">уншиж байна…</p>
        )}
      </div>
    );
  }

  const s = data.summary;
  const pct = s.total ? Math.round((s.valid / s.total) * 100) : 0;
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "Бүгд", count: data.items.length },
    { key: "pending", label: "Хүлээж буй", count: s.pending + s.stale },
    { key: "flagged", label: "AI анхааруулгатай", count: data.precheck.summary?.flagged ?? data.items.filter((i) => i.flags.length).length },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lead font-extrabold">Golden Set хяналт</h1>
          <p className="mt-1 font-mono text-small text-sumi-500">
            dev-only · {data.golden.size} зүйл · decisions → content/mn/golden-decisions.json
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-small text-sumi-500">READY_FOR_TTS</p>
          <p className={`text-body-sm font-extrabold ${s.readyForTts ? "text-matcha-600" : "text-shu-600"}`}>
            {s.readyForTts ? "YES" : "NO"}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-sumi-900/10 bg-washi-50 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-body-sm font-bold">
            Reviewed <span className="font-mono">{s.reviewed}</span> / <span className="font-mono">{s.total}</span>
            <span className="ml-2 font-mono text-small text-sumi-500">({pct}% зөвшөөрөгдсөн)</span>
          </p>
          <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
            <span className="rounded-full bg-matcha-100 px-2 py-0.5 text-matcha-600">approved {s.approved}</span>
            <span className="rounded-full bg-ai-100 px-2 py-0.5 text-ai-600">edited {s.edited}</span>
            <span className="rounded-full bg-shu-50 px-2 py-0.5 text-shu-600">rejected {s.rejected}</span>
            <span className="rounded-full bg-washi-200 px-2 py-0.5 text-sumi-600">pending {s.pending}</span>
            {s.stale > 0 && <span className="rounded-full bg-kin-50 px-2 py-0.5 text-sumi-700">stale {s.stale}</span>}
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-washi-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-matcha-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => { setFilter(f.key); setIndex(0); }}
              aria-pressed={filter === f.key}
              className={`min-h-9 rounded-xl border px-3 text-small font-bold transition-colors ${
                filter === f.key
                  ? "border-sumi-900 bg-sumi-900 text-washi-50"
                  : "border-sumi-900/15 bg-white text-sumi-700 hover:bg-washi-100"
              }`}
            >
              {f.label} <span className="font-mono opacity-70">{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <p className="mt-3 rounded-xl border border-matcha-200 bg-matcha-50 px-3 py-2 text-small font-bold text-matcha-600">{notice}</p>
      )}
      {error && (
        <p className="mt-3 rounded-xl border border-shu-200 bg-shu-50 px-3 py-2 text-small text-shu-700">{error}</p>
      )}

      {!current ? (
        <div className="mt-8 rounded-2xl border border-sumi-900/10 bg-washi-50 p-10 text-center">
          <p className="text-lead font-extrabold">{filter === "pending" ? "Хүлээж буй зүйл үлдсэнгүй 🎉" : "Энэ шүүлтээр зүйл алга"}</p>
          <p className="mt-2 text-body-sm text-sumi-500">
            {filter === "pending"
              ? "Бүх Golden Set шийдвэрлэгдлээ. `npm run content:review-status` ажиллуулж баталгаажуулна уу."
              : "Өөр шүүлт сонгоно уу."}
          </p>
        </div>
      ) : (
        <>
          <article className="mt-4 overflow-hidden rounded-2xl border border-sumi-900/10 bg-white">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-sumi-900/10 bg-washi-50 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-sumi-900 px-2 py-0.5 font-mono text-[11px] font-bold text-washi-50">{current.lvl}</span>
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                  current.status === "approved" ? "border-matcha-200 bg-matcha-50 text-matcha-600"
                  : current.status === "edited" ? "border-ai-200 bg-ai-50 text-ai-600"
                  : current.status === "rejected" ? "border-shu-200 bg-shu-50 text-shu-600"
                  : current.status === "stale" ? "border-kin-400/40 bg-kin-50 text-sumi-700"
                  : "border-sumi-900/10 bg-washi-100 text-sumi-600"
                }`}>
                  {STATUS_LABEL[current.status] ?? current.status}
                </span>
                {current.staleReason && <span className="text-[11px] text-sumi-500">{current.staleReason}</span>}
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-sumi-500">
                <span>{Math.min(index + 1, filtered.length)} / {filtered.length}</span>
                <button type="button" onClick={() => move(-1)} className="rounded-lg border border-sumi-900/10 px-2 py-1 hover:bg-white" aria-label="Өмнөх">↑ K</button>
                <button type="button" onClick={() => move(1)} className="rounded-lg border border-sumi-900/10 px-2 py-1 hover:bg-white" aria-label="Дараах">↓ J</button>
              </div>
            </header>

            <div className="grid gap-0 md:grid-cols-2">
              <section className="border-b border-sumi-900/10 p-5 md:border-b-0 md:border-r">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sumi-400">Япон</p>
                <p className="mt-2 font-mincho text-[2.4rem] leading-none font-bold text-sumi-900">{current.w}</p>
                <p className="mt-2 text-body-sm text-sumi-600">
                  <span className="text-sumi-400">уншлага </span>
                  <span className="font-mono">{current.r}</span>
                </p>
                {current.en.length > 0 && (
                  <p className="mt-1 text-small text-sumi-500">{current.en.join(" · ")}</p>
                )}
                <div className="mt-4 space-y-2">
                  {current.examples.map((ex, i) => (
                    <div key={i} className="rounded-xl bg-washi-100 p-3">
                      <p className="text-body-sm leading-relaxed text-sumi-900">{ex.ja}</p>
                      <p className="mt-1 text-body-sm leading-relaxed text-sumi-600">{ex.mn ?? <span className="text-shu-600">MN орчуулга дутуу</span>}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sumi-400">Монгол</p>
                {editing ? (
                  <div className="mt-2">
                    <textarea
                      ref={editRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={3}
                      className="w-full resize-y rounded-xl border border-sumi-900/20 bg-white p-3 text-body leading-relaxed outline-none focus:border-ai-400 focus:ring-2 focus:ring-ai-200"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={saveEdit} disabled={!draft.trim() || busy} className="min-h-11 rounded-xl bg-ai-500 px-4 text-body-sm font-bold text-white disabled:opacity-50">
                        Хадгалах · ⌘/Ctrl+Enter
                      </button>
                      <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-xl border border-sumi-900/15 px-4 text-body-sm font-bold text-sumi-700">Цуцлах</button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-body leading-relaxed font-bold text-sumi-900">{current.currentMn || <span className="text-shu-600">ХООСОН</span>}</p>
                )}
                {current.decision?.mn && current.decision.status === "edited" && (
                  <p className="mt-2 rounded-lg bg-ai-50 px-2 py-1 text-small text-ai-600">Хүний засвар: {current.decision.mn}</p>
                )}
                {current.decision?.reason && (
                  <p className="mt-2 rounded-lg bg-shu-50 px-2 py-1 text-small text-shu-600">Шалтгаан: {current.decision.reason}</p>
                )}

                <div className="mt-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-sumi-400">
                    AI_PRECHECK<span className="ml-1 normal-case tracking-normal text-sumi-400">(зөвхөн санал — шийдвэр биш)</span>
                  </p>
                  {current.flags.length === 0 ? (
                    <p className="mt-2 text-small text-matcha-600">✓ Анхааруулга байхгүй</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {current.flags.map((f) => (
                        <li key={f.code} className={`rounded-xl border px-2.5 py-1.5 text-small ${severityTone[f.severity] ?? severityTone.low}`}>
                          <span className="font-mono text-[10px] font-bold uppercase">{f.code}</span>
                          <span className="ml-1.5">{f.reason}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {current.suggestedMn && (
                    <button
                      type="button"
                      onClick={() => { setDraft(current.suggestedMn ?? ""); setEditing(true); }}
                      className="mt-2 rounded-xl border border-ai-200 bg-ai-50 px-3 py-2 text-small font-bold text-ai-600"
                    >
                      Санал ашиглах: {current.suggestedMn}
                    </button>
                  )}
                </div>
              </section>
            </div>

            <footer className="border-t border-sumi-900/10 bg-washi-50 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void decide("approved")} disabled={busy} className="min-h-11 rounded-xl bg-matcha-500 px-4 text-body-sm font-bold text-white disabled:opacity-50">
                  A · Зөвшөөрөх
                </button>
                <button type="button" onClick={startEdit} className="min-h-11 rounded-xl border border-sumi-900/15 bg-white px-4 text-body-sm font-bold text-sumi-800">
                  E · Засах
                </button>
                <button type="button" onClick={() => setRejectOpen((v) => !v)} aria-expanded={rejectOpen} className="min-h-11 rounded-xl border border-shu-200 bg-shu-50 px-4 text-body-sm font-bold text-shu-600">
                  R · Татгалзах
                </button>
                <button type="button" onClick={() => void undo()} disabled={busy} className="min-h-11 rounded-xl border border-sumi-900/15 bg-white px-4 text-body-sm font-bold text-sumi-700 disabled:opacity-50">
                  U · Буцаах
                </button>
                <span className="ml-auto font-mono text-[11px] text-sumi-500">
                  {data.precheck.generatedAt ? `precheck ${data.precheck.generatedAt.slice(0, 16).replace("T", " ")}` : "precheck ажиллуулаагүй — npm run content:precheck"}
                </span>
              </div>
              {rejectOpen && (
                <div className="mt-3 rounded-xl border border-shu-200 bg-white p-2">
                  <p className="px-1 pb-1 text-[11px] font-bold text-sumi-500">Шалтгаан сонгоно уу (1–4 эсвэл товш)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {REASONS.map((reason, i) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => void decide("rejected", undefined, reason)}
                        className="min-h-10 rounded-lg border border-shu-200 bg-shu-50 px-3 text-small font-bold text-shu-700 hover:bg-shu-100"
                      >
                        <span className="mr-1 font-mono text-[10px] opacity-60">{i + 1}</span>{reason}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="mt-2 font-mono text-[10px] leading-relaxed text-sumi-400">
                A approve · E edit (Ctrl/Cmd+Enter save) · R reject (1–4) · J/↓ K/↑ navigate · U undo · Esc close
              </p>
            </footer>
          </article>

          <p className="mt-3 font-mono text-[11px] text-sumi-400">
            Хүний шийдвэр шууд репозиторид хадгалагдана. AI_PRECHECK нь human_reviewed тоолуурт хэзээ ч нөлөөлөхгүй.
          </p>
        </>
      )}
    </div>
  );
}
