import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../utils/cn";
import {
  compareKanji, makeUserStroke, parseKanji, scaleFor, VERDICT_MN,
  type CompareResult, type Stroke, type UserStroke,
} from "../lib/stroke";
import { Bar, Button, Chip } from "./ui";
import { useStore } from "../lib/store";
import { ui } from "../lib/i18n";

type Tool = "pen" | "erase";

/**
 * Ханз бичих дасгалын талбар.
 * KanjiVG-ийн вектор замыг хөтөч болгон харуулж, хэрэглэгчийн зурсныг
 * зурлагын тоо, дараалал, хэлбэрээр үнэлнэ.
 */
export function StrokePad({
  kanji, paths, size = 320, onResult, trace: initialTrace = true, onToggleTrace,
}: {
  kanji: string;
  paths: string[];
  size?: number;
  onResult?: (r: CompareResult) => void;
  trace?: boolean;
  /** Гадаад төлөвтэй болгох — хуудасны «Хөтөч шугам» унтраалгатай синхрон. */
  onToggleTrace?: () => void;
}) {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const tr = ui[language];
  const target: Stroke[] = useMemo(() => parseKanji(paths), [paths]);
  /* Талбарын хэмжээ контейнерээс хамаарна: 320px дэлгэц дээр тогтмол 320px
     талбар нь картаас халин гардаг байсан. */
  const wrapRef = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState(size);
  const [userStrokes, setUserStrokes] = useState<UserStroke[]>([]);
  const [live, setLive] = useState<[number, number][]>([]);
  const [result, setResult] = useState<CompareResult | null>(null);
  const verdictText = result
    ? { perfect: tr.verdictPerfect, good: tr.verdictGood, ok: tr.verdictOk, retry: tr.verdictRetry }[result.verdict]
    : "";
  const [tool, setTool] = useState<Tool>("pen");
  const [localTrace, setLocalTrace] = useState(initialTrace);
  const trace = onToggleTrace ? initialTrace : localTrace;
  const toggleTrace = () => (onToggleTrace ? onToggleTrace() : setLocalTrace((v) => !v));
  const [hint, setHint] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  /** Татсан цэгүүдийг ref-д хадгална: state updater дотор event объектыг
   *  уншихад React 19 үед `currentTarget` null болж хуудсыг унагадаг байв. */
  const liveRef = useRef<[number, number][]>([]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setSide(Math.max(180, Math.min(size, w)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [size]);

  const t = useMemo(() => scaleFor(side), [side]);

  /* ── зурлагыг дахин зурах ── */
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = side * dpr;
    c.height = side * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, side, side);

    // KanjiVG-ийн координатын систем рүү шилжих transform
    const enter = () => {
      ctx.save();
      ctx.translate(t.ox, t.oy);
      ctx.scale(t.k, t.k);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    };
    const leave = () => ctx.restore();

    // 1) Хөтөч шугам
    if (trace) {
      enter();
      ctx.strokeStyle = "rgba(28,27,24,0.14)";
      ctx.lineWidth = 6 / t.k;
      for (const s of target) ctx.stroke(new Path2D(s.d));
      leave();
    }

    // 2) Дараагийн зурлагын зөвлөмж
    if (hint > 0 && hint <= target.length) {
      enter();
      ctx.strokeStyle = "rgba(204,70,48,0.5)";
      ctx.lineWidth = 5 / t.k;
      ctx.setLineDash([5 / t.k, 4 / t.k]);
      ctx.stroke(new Path2D(target[hint - 1].d));
      leave();
    }

    // 3) Хэрэглэгчийн бичсэн шугамууд
    ctx.save();
    ctx.strokeStyle = "#1c1b18";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of userStrokes) {
      ctx.beginPath();
      s.pts.forEach((p, i) => {
        const [x, y] = [t.ox + p[0] * t.k, t.oy + p[1] * t.k];
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    if (live.length > 1) {
      ctx.strokeStyle = "#2f5385";
      ctx.beginPath();
      live.forEach((p, i) => {
        const [x, y] = [t.ox + p[0] * t.k, t.oy + p[1] * t.k];
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.restore();

    // 4) Зурлагын эхлэлийн цэгүүд
    ctx.save();
    target.forEach((s, i) => {
      const [x, y] = [t.ox + s.s[0] * t.k, t.oy + s.s[1] * t.k];
      ctx.fillStyle = i === hint - 1 ? "rgba(204,70,48,0.75)" : "rgba(28,27,24,0.18)";
      ctx.beginPath();
      ctx.arc(x, y, i === hint - 1 ? 4.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }, [side, t, target, userStrokes, live, trace, hint]);

  /* ── pointer ── */
  const pos = useCallback((e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * side;
    const y = ((e.clientY - r.top) / r.height) * side;
    return [(x - t.ox) / t.k, (y - t.oy) / t.k];
  }, [side, t]);

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* Синтетик pointer (тест, зарим браузер) дэмжигдэхгүй — зурахад саадгүй. */
    }
    if (tool === "erase") {
      setUserStrokes((s) => s.slice(0, -1));
      setResult(null);
      return;
    }
    drawing.current = true;
    setResult(null);
    liveRef.current = [pos(e)];
    setLive(liveRef.current);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    if (liveRef.current.length > 90) return;
    liveRef.current = [...liveRef.current, pos(e)];
    setLive(liveRef.current);
  };

  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const l = liveRef.current;
    liveRef.current = [];
    setLive([]);
    const s = makeUserStroke(l);
    if (s) setUserStrokes((prev) => [...prev, s]);
  };

  const resetPad = () => {
    liveRef.current = [];
    setUserStrokes([]);
    setLive([]);
    setResult(null);
    setHint(0);
  };

  const check = () => {
    const r = compareKanji(target, userStrokes);
    setResult(r);
    onResult?.(r);
  };

  const tone = result ? VERDICT_MN[result.verdict].tone : "sumi";
  const hasTarget = target.length > 0;

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div ref={wrapRef} className="w-full shrink-0 sm:w-auto">
        <div className="relative mx-auto rounded-2xl border border-sumi-900/12 bg-white p-1.5 shadow-sm sm:mx-0">
          <div className="grid-paper relative overflow-hidden rounded-xl" style={{ width: side, height: side }}>
            <canvas
              ref={canvasRef}
              style={{ width: side, height: side, touchAction: "none" }}
              className="absolute inset-0 cursor-crosshair"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onPointerLeave={up}
            />
            {userStrokes.length === 0 && live.length === 0 && (
              <span
                className="pointer-events-none absolute inset-0 grid select-none place-items-center font-mincho font-bold text-sumi-900/[0.07]"
                style={{ fontSize: side * 0.58 }}
              >
                {kanji}
              </span>
            )}
          </div>
          <span className="pointer-events-none absolute bottom-3 left-4 font-mono text-caption font-bold text-sumi-500">
            {kanji} · {tr.strokesN(target.length)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button size="sm" variant={tool === "pen" ? "dark" : "outline"} className="w-full sm:w-auto" onClick={() => setTool("pen")}>{tr.writePen}</Button>
          <Button size="sm" variant={tool === "erase" ? "dark" : "outline"} className="w-full sm:w-auto" onClick={() => { setTool("erase"); setUserStrokes((s) => s.slice(0, -1)); setResult(null); }}>{tr.writeUndo}</Button>
          <Button size="sm" variant="outline" className="w-full sm:w-auto" onClick={toggleTrace}>{trace ? tr.writeTraceOff : tr.writeTraceOn}</Button>
          <Button size="sm" variant="ghost" className="w-full sm:w-auto" onClick={resetPad}>{tr.writeClear}</Button>
        </div>
      </div>

      <div className="w-full min-w-0 flex-1 space-y-3">
        <div className="card-flat p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-small font-bold text-sumi-800">{tr.writeProgressTitle}</p>
            <Chip tone={userStrokes.length >= target.length ? "matcha" : "kin"}>
              {tr.writeStrokesOf(userStrokes.length, target.length)}
            </Chip>
          </div>
          <Bar
            value={Math.min(1, userStrokes.length / Math.max(1, target.length))}
            tone={userStrokes.length >= target.length ? "matcha" : "kin"}
            className="mt-2.5"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={check} disabled={userStrokes.length === 0 || !hasTarget}>{tr.writeCheckBtn}</Button>
            <Button size="sm" variant="outline" onClick={() => setHint((h) => Math.min(target.length, h + 1))} disabled={hint >= target.length}>
              {tr.writeNextStrokeBtn}
            </Button>
          </div>
        </div>

        {!hasTarget && (
          <p className="rounded-xl border border-kin-200 bg-kin-50 px-3.5 py-2.5 text-caption font-bold leading-relaxed text-kin-700">
            {tr.writeNoStrokeData}
          </p>
        )}

        {result && (
          <div className={cn("animate-pop rounded-2xl border p-4", `border-${tone}-200 bg-${tone}-50`)}>
            <div className="flex items-baseline justify-between">
              <p className={cn("text-body font-extrabold", `text-${tone}-700`)}>{verdictText}</p>
              <p className="font-mono text-title font-extrabold tabnum leading-none text-sumi-900">{result.score}%</p>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { l: tr.scoreStrokes, v: `${result.strokeCount.user}/${result.strokeCount.expected}` },
                { l: tr.scoreOrder, v: `${result.orderScore}%` },
                { l: tr.scoreShape, v: `${result.shapeScore}%` },
              ].map((x) => (
                <div key={x.l} className="rounded-xl bg-white/80 px-3 py-2">
                  <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{x.l}</p>
                  <p className="mt-0.5 font-mono text-body-sm font-extrabold tabnum">{x.v}</p>
                </div>
              ))}
            </div>
            {(result.missing.length > 0 || result.extra.length > 0) && (
              <p className="mt-3 text-caption font-bold text-sumi-600">
                {result.missing.length > 0 && <>{tr.writeMissing(result.missing.length)} </>}
                {result.extra.length > 0 && <>{tr.writeExtra(result.extra.length)} </>}
                {result.matches.length > 0 && <>{tr.writeMatched(result.matches.length)}</>}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={resetPad}>{tr.writeRetry}</Button>
              {!trace && <Button size="sm" variant="ghost" onClick={toggleTrace}>{tr.writeShowAnswer}</Button>}
            </div>
          </div>
        )}

        <p className="rounded-xl bg-white/60 px-3.5 py-2.5 text-caption leading-relaxed text-sumi-600">
          {tr.writeSourceNote}
        </p>
      </div>
    </div>
  );
}

/** SRS-д ханз/үг нэмэх товч. */
export function AddToSrs({ id, asNew = true }: { id: string; asNew?: boolean }) {
  const { doc, actions } = useStore();
  const tr = ui[doc.profile.language ?? "mn"];
  const has = !!doc.srs[id];
  return (
    <Button size="sm" variant={has ? "soft" : "outline"} onClick={() => actions.grade(id, 2, { isNew: !has && asNew })}>
      {has ? tr.srsIn : `+ ${tr.srsAdd}`}
    </Button>
  );
}
