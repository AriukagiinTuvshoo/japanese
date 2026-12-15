import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { loadFullData } from "../lib/data";
import type { Level } from "../lib/types";
import { LEVELS } from "../lib/types";
import { LEVEL_LABEL, TYPE_LABEL } from "../lib/text";
import { PLACEMENT_TOTAL, buildPlacementQuestions, type PlacementQuestion } from "../lib/placement";
import { Bar, Button, Card, Chip, LevelBadge, Ring, SectionTitle, Spinner } from "../components/ui";
import { ui } from "../lib/i18n";

export default function Placement() {
  const { actions, doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [stage, setStage] = useState<"intro" | "run" | "result">("intro");
  const [qs, setQs] = useState<PlacementQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [loading, setLoading] = useState(false);

  const start = async () => {
    setLoading(true);
    const data = await loadFullData();
    const ordered = buildPlacementQuestions({
      vocabByLevel: data.vocabByLevel,
      kanjiByLevel: data.kanjiByLevel,
      grammarByLevel: data.grammarByLevel,
    }, language);
    setQs(ordered);
    setAnswers(ordered.map(() => null));
    setIdx(0); setPicked(null); setStage("run"); setLoading(false);
  };

  /** Хариултын хураангуй — сүүлийн хариултыг ч оруулж тооцно. */
  const tally = (list: (number | null)[]) => {
    const m: Record<string, { perLevel: Record<string, { c: number; t: number }> }> = {};
    qs.forEach((q, i) => {
      m[q.kind] ??= { perLevel: {} };
      m[q.kind].perLevel[q.level] ??= { c: 0, t: 0 };
      m[q.kind].perLevel[q.level].t++;
      if (list[i] === q.answer) m[q.kind].perLevel[q.level].c++;
    });
    return m;
  };
  const byKind = useMemo(() => tally(answers), [qs, answers]);

  const finish = (finalAnswers: (number | null)[] = answers) => {
    const summary = tally(finalAnswers);
    const detail: Record<string, Level> = {};
    for (const [kind, v] of Object.entries(summary)) {
      let best: Level = "N5";
      for (const l of LEVELS) {
        const r = v.perLevel[l];
        if (r && r.c / r.t >= 0.6) best = l;
      }
      detail[kind] = best;
    }
    const scores = Object.values(summary).map((v) => {
      let best = 0;
      for (const l of LEVELS) {
        const r = v.perLevel[l];
        if (r && r.c / r.t >= 0.6) best = LEVELS.indexOf(l) + 1;
      }
      return best;
    });
    const avg = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
    const overall = avg < 1 ? "zero" : LEVELS[Math.max(0, Math.min(4, Math.round(avg) - 1))];
    actions.setPlacement(overall, detail);
    setStage("result");
  };

  /** Хариулт (эсвэл «Мэдэхгүй») дараа дараагийн асуулт руу. */
  const advance = (value: number | null) => {
    const next = answers.slice();
    next[idx] = value;
    setAnswers(next);
    setPicked(null);
    if (idx + 1 >= qs.length) finish(next);
    else setIdx(idx + 1);
  };

  /* Гарын 1–4 ба Enter — хулганагүй бөглөхөд. */
  useEffect(() => {
    if (stage !== "run") return;
    const onKey = (e: KeyboardEvent) => {
      if (picked === null && /^[1-4]$/.test(e.key)) setPicked(Number(e.key) - 1);
      else if (picked !== null && e.key === "Enter") advance(picked);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (stage === "result") {
    const correct = qs.reduce((a, q, i) => a + (answers[i] === q.answer ? 1 : 0), 0);
    const overall = doc.placement?.level ?? "N5";
    const detail = doc.placement?.detail ?? {};
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="text-center">
          <p className="text-caption font-medium tracking-[0.18em] text-shu-500">{t.termPlacement}</p>
          <h1 className="mt-1 text-title font-extrabold">{t.yourLevel}</h1>
        </div>

        <Card>
          <div className="flex flex-wrap items-center gap-6">
            <Ring value={correct / Math.max(1, qs.length)} size={112} stroke={9} tone="shu">
              <div className="text-center">
                <p className="font-mono text-title font-extrabold leading-none tabnum">{correct}</p>
                <p className="mt-0.5 text-caption font-bold text-sumi-400">/ {qs.length}</p>
              </div>
            </Ring>
            <div className="min-w-0 flex-1">
              <p className="text-caption font-bold uppercase tracking-wider text-sumi-400">{t.computedLevel}</p>
              <p className="mt-1 flex items-center gap-3">
                <span className="font-mono text-[2.4rem] font-extrabold leading-none">
                  {overall === "zero" ? t.beginnerWord : overall}
                </span>
                {overall !== "zero" && <LevelBadge level={overall as Level} />}
              </p>
              <p className="mt-2 text-small leading-relaxed text-sumi-600">
                {overall === "zero"
                  ? t.zeroAdvice
                  : t.levelAdvice(LEVEL_LABEL[language][overall as Level])}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {(["vocab", "kanji", "grammar"] as const).map((k) => {
              const l = detail[k];
              const v = byKind[k];
              const total = v ? Object.values(v.perLevel).reduce((a, r) => a + r.t, 0) : 0;
              const corr = v ? Object.values(v.perLevel).reduce((a, r) => a + r.c, 0) : 0;
              return (
                <div key={k} className="card-flat p-4">
                  <p className="text-caption font-bold uppercase tracking-wide text-sumi-400">
                    {k === "vocab" ? t.vocab : k === "kanji" ? t.kanji : t.grammar}
                  </p>
                  <p className="mt-1.5 flex items-center gap-2">
                    <span className="font-mono text-lead font-extrabold leading-none">{l ?? "—"}</span>
                    {l && <LevelBadge level={l} size="sm" />}
                  </p>
                  <p className="mt-2 font-mono text-caption tabnum text-sumi-500">{t.correct2N(corr, total)}</p>
                  <Bar value={corr / Math.max(1, total)} tone="ai" className="mt-2" height={5} />
                </div>
              );
            })}
          </div>

          <div className="mt-6 rounded-2xl border border-ai-100 bg-ai-50/60 p-4">
            <p className="text-body-sm font-extrabold text-ai-700">{t.startPoint}</p>
            <ul className="mt-2 space-y-1.5 text-small text-ai-700">
              {(["vocab", "kanji", "grammar"] as const).map((k) => {
                const l = detail[k];
                if (!l) return null;
                return (
                  <li key={k}>
                    {t.startAtLevel(l, k === "vocab" ? t.vocab.toLowerCase() : k === "kanji" ? t.kanji.toLowerCase() : t.grammar.toLowerCase())}{" "}
                    <a href={`#/${k === "vocab" ? "vocab" : k === "kanji" ? "kanji" : "grammar"}?level=${l}`}
                      className="font-bold underline underline-offset-4">
                      {t.startHere}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => navigate(`plan`)}>{t.createPlanBtn}</Button>
            <Button variant="outline" onClick={() => { setStage("intro"); setQs([]); }}>{t.retakeBtn}</Button>
            <Button variant="ghost" onClick={() => navigate("home")}>{t.homeShort}</Button>
          </div>
        </Card>

        <Card>
          <SectionTitle jp="解答" title={t.answerBreakdown} sub={t.answerBreakdownSub} />
          <div className="space-y-4">
            {(["vocab", "kanji", "grammar"] as const).map((k) => (
              <div key={k}>
                <p className="text-small font-bold text-sumi-700">{k === "vocab" ? t.vocab : k === "kanji" ? t.kanji : t.grammar}</p>
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {LEVELS.map((l) => {
                    const r = byKind[k]?.perLevel[l];
                    const p = r ? r.c / r.t : 0;
                    return (
                      <div key={l} className={cn("rounded-lg px-2 py-2 text-center",
                        !r ? "bg-sumi-900/4" : p >= 0.6 ? "bg-matcha-100" : p >= 0.3 ? "bg-kin-100" : "bg-shu-50")}>
                        <p className="font-mono text-caption font-bold">{l}</p>
                        <p className="mt-0.5 font-mono text-caption font-extrabold tabnum">{r ? `${r.c}/${r.t}` : "—"}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  if (stage === "run") {
    const q = qs[idx];
    const isCorrect = picked !== null && picked === q.answer;
    const kindLabel = q.kind === "vocab" ? t.vocab : q.kind === "kanji" ? t.kanji : t.grammar;
    const hint = q.kind === "vocab" ? t.placementHintVocab
      : q.kind === "kanji" ? t.placementHintKanji : t.placementHintGrammar;
    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center gap-3">
          <span className="shrink-0 whitespace-nowrap font-mono text-caption font-bold tabnum text-sumi-700">{idx + 1} / {qs.length}</span>
          <div className="min-w-0 flex-1">
            <Bar value={(idx + (picked !== null ? 1 : 0)) / qs.length} tone="shu" height={5} />
          </div>
          <Button variant="ghost" size="sm" className="shrink-0"
            onClick={() => { setStage("intro"); setQs([]); setAnswers([]); setIdx(0); setPicked(null); }}>
            {t.placementExit}
          </Button>
        </div>

        <Card className="p-6">
          <div className="flex flex-wrap items-center gap-2">
            <LevelBadge level={q.level} size="sm" />
            <Chip tone="ai">{kindLabel}</Chip>
            {q.kind !== "kanji" && (
              <Chip tone="sumi">{TYPE_LABEL[language][q.kind === "vocab" ? "n" : "exp"]}</Chip>
            )}
          </div>
          <p className="mt-4 text-small font-semibold text-sumi-700">{hint}</p>
          <p className={cn("mt-3 font-jp font-bold text-sumi-900", q.prompt.length <= 3 ? "text-[3rem]" : q.prompt.length <= 12 ? "text-title" : "text-subhead")}>
            {q.prompt}
          </p>
          <div className="mt-6 space-y-2.5">
            {q.options.map((o, i) => (
              <button key={i} onClick={() => picked === null && setPicked(i)}
                disabled={picked !== null}
                className={cn("flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-body-sm font-semibold transition",
                  picked !== null && i === q.answer ? "border-matcha-400 bg-matcha-50"
                    : picked === i ? "border-shu-400 bg-shu-50"
                      : "border-sumi-900/10 bg-white/70 hover:border-ai-400")}>
                <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg font-mono text-caption font-bold",
                  picked !== null && i === q.answer ? "bg-matcha-500 text-white" : picked === i ? "bg-shu-500 text-white" : "bg-sumi-900/6 text-sumi-700")}>
                  {String.fromCharCode(65 + i)}
                </span>
                {o}
              </button>
            ))}
          </div>

          {picked === null && (
            <p className="mt-3 text-caption font-semibold text-sumi-600">{t.chooseAnswer2} · A/B/C/D</p>
          )}

          {picked !== null && (
            <p className={cn("mt-4 rounded-xl px-3.5 py-2.5 text-small font-bold",
              isCorrect ? "bg-matcha-50 text-matcha-600" : "bg-shu-50 text-shu-700")}>
              {isCorrect ? `✓ ${t.correct2}` : `✕ ${t.wrong2}`} — {q.explain}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {picked !== null ? (
              <Button size="lg" onClick={() => advance(picked)}>
                {idx + 1 >= qs.length ? t.showResult : t.nextBtn}
              </Button>
            ) : (
              <Button size="lg" variant="outline" onClick={() => advance(null)}>{t.placementDontKnow}</Button>
            )}
            {picked !== null && idx + 1 < qs.length && (
              <Button variant="ghost" size="sm" className="ml-auto"
                onClick={() => { const n = answers.slice(); n[idx] = picked; finish(n); }}>
                {t.finishShort}
              </Button>
            )}
          </div>
          <p className="mt-3 text-caption text-sumi-600">{t.placementKeys}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <p className="text-caption font-medium tracking-[0.18em] text-shu-600">{t.termPlacement}</p>
        <h1 className="mt-1 text-title font-extrabold">{t.placementHero}</h1>
      </div>
      <Card className="sm:p-7">
        <div className="flex flex-wrap gap-1.5">
          <Chip tone="sumi">{t.questionsN(PLACEMENT_TOTAL)}</Chip>
          <Chip tone="ai">N5–N1</Chip>
          <Chip tone="kin">{t.vocab} · {t.kanji} · {t.grammar}</Chip>
        </div>
        <p className="mt-4 text-body-sm leading-relaxed text-sumi-700">
          {t.placementIntro}
        </p>
        <ul className="mt-4 space-y-2 text-small text-sumi-700">
          <li>{t.placementB1}</li>
          <li>{t.placementB2}</li>
          <li>{t.placementB3}</li>
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button size="lg" onClick={start} disabled={loading}>{loading ? t.preparing : t.startTest}</Button>
          <Button variant="outline" size="lg" onClick={() => {
            actions.setPlacement("zero", {});
            navigate("kana");
          }}>
            {t.startFromKana}
          </Button>
        </div>
        {loading && <Spinner label={t.genQ2} lang={language} />}
      </Card>
    </div>
  );
}
