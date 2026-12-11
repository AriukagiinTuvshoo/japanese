import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { navigate, useQuery } from "../lib/router";
import { useStore } from "../lib/store";
import { READING, loadFullData } from "../lib/data";
import { QUIZ_MODES, buildQuiz, quizModeLabel, type QuizMode, type QuizSet } from "../lib/study";
import { weakKinds as weakKindStats } from "../lib/stats";
import type { Level } from "../lib/types";
import { LEVELS } from "../lib/types";
import { Button, Card, Chip, LevelBadge, SectionTitle, Select, Spinner } from "../components/ui";
import { QuizRunner } from "../components/QuizRunner";
import { ui } from "../lib/i18n";
import { mistakeCounts, mistakeRemaining } from "../lib/deletions";

const TONES: Record<string, string> = {
  shu: "bg-shu-50 text-shu-600", ai: "bg-ai-50 text-ai-600",
  matcha: "bg-matcha-50 text-matcha-600", kin: "bg-kin-50 text-kin-600", murasaki: "bg-murasaki-50 text-murasaki-600",
};

export default function Quiz() {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const { query, set } = useQuery();
  const level = (query.level as Level) || (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current);
  const mode = (query.mode as QuizMode) || null;
  const count = doc.profile.quiz.count;
  const [set_, setSet] = useState<QuizSet | null>(null);
  const [loading, setLoading] = useState(false);
  const [emptyMsg, setEmptyMsg] = useState<string | null>(null);
  const mistakeTally = useMemo(() => mistakeCounts(doc.mistakes), [doc.mistakes]);

  /* Home болон Progress-той ижил нэг тооцоо (`stats.weakKinds`). */
  const weakKinds = useMemo(
    () => weakKindStats(doc.quizzes, { limit: 3 }).map((r) => r.kind),
    [doc.quizzes],
  );

  const start = async (m: QuizMode) => {
    setLoading(true);
    setEmptyMsg(null);
    const data = await loadFullData();
    const result = buildQuiz(
      { mode: m, level, count: m === "mistakes" ? Math.max(5, doc.mistakes.length) : count, lang: language },
      { vocab: data.vocab, kanji: data.kanji, grammar: data.grammar, reading: READING, weakKinds, mistakeIds: doc.mistakes.map((x) => x.id) },
    );
    if (!result.questions.length) {
      setLoading(false);
      // Determine if this is a grammar-MN mode with no MN translations
      if ((m === "grammar-mn" || m === "grammar-use" || m === "mixed") && language === "mn") {
        setEmptyMsg(t.grammarMnInsufficient);
      }
      return;
    }
    setSet(result);
    set({ mode: m });
    setLoading(false);
  };

  useEffect(() => {
    if (mode && !set_) void start(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  if (set_) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => { setSet(null); set({ mode: "" }); }}>{t.backToKinds}</Button>
          <Chip tone="ai">{quizModeLabel(set_.mode, language)}</Chip>
          <LevelBadge level={set_.level} size="sm" />
          <span className="text-small font-semibold text-sumi-600">{t.questionsN(set_.questions.length)}</span>
        </div>
        <QuizRunner
          questions={set_.questions}
          options={{
            title: quizModeLabel(set_.mode, language),
            reveal: true,
            /* Дасгалын үр дүнг тогтвортой төрлийн id-аар бичнэ. */
            log: { kind: set_.mode, level: set_.level },
          }}
          onClose={() => { setSet(null); set({ mode: "" }); }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-jp text-caption tracking-[0.3em] text-shu-500">練習問題</p>
          <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.quizHero}</h1>
          <p className="mt-1.5 text-body-sm text-sumi-600">
            {t.quizHeroSub}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={level} onChange={(v) => set({ level: v })} options={LEVELS.map((l) => ({ id: l, label: l }))} />
          <Select value={String(count)} onChange={(v) => actions.patchProfile({ quiz: { count: Number(v) } })}
            options={[10, 15, 20, 30, 50].map((n) => ({ id: String(n), label: t.questionsN(n) }))} />
        </div>
      </div>

      {weakKinds.length > 0 && (
        <Card className="border-kin-200 bg-kin-50/60">
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-kin-500 font-mincho text-reading font-bold text-white">弱</span>
            <div className="min-w-0 flex-1">
              <p className="text-body-sm font-extrabold text-kin-700">{t.weakDetected}</p>
              <p className="mt-0.5 text-small text-sumi-600">
                {t.weakDetectedSub(weakKinds.map((k) => quizModeLabel(k, language)).join(", "))}
              </p>
            </div>
            <Button onClick={() => start("weak")}>{t.drillWeakBtn}</Button>
          </div>
        </Card>
      )}

      {doc.mistakes.length > 0 && (
        <Card className="card-quiet">
          <SectionTitle jp="間違い" title={t.mistakesTitle2}
            sub={t.mistakesCountSub(mistakeTally.records, mistakeTally.remaining)}
            right={<Button size="sm" variant="outline" onClick={() => navigate("mistakes")}>{t.detailsLink2}</Button>} />
          <div className="flex flex-wrap gap-2">
            {doc.mistakes.slice(0, 8).map((m) => (
              <Chip key={m.id} tone={mistakeRemaining(m) > 2 ? "shu" : "kin"}>
                <span className="font-jp">{m.prompt}</span> ×{mistakeRemaining(m)}
              </Chip>
            ))}
          </div>
          <Button className="mt-4" onClick={() => start("mistakes")}>{t.drillMistakesBtn}</Button>
        </Card>
      )}

      <SectionTitle jp="形式を選ぶ" title={t.pickKind} sub={t.pickKindSub(level, count)} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {QUIZ_MODES.map((q) => (
          <button key={q.id} onClick={() => start(q.id)} disabled={loading}
            className="card flex items-start gap-3.5 p-4 text-left transition hover:-translate-y-1 hover:border-shu-300 disabled:opacity-50">
            <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mincho text-subhead font-bold", TONES[q.tone])}>
              {q.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-body-sm font-extrabold text-sumi-900">{language === "en" ? q.labelEn : q.label}</span>
              <span className="mt-0.5 block text-small leading-snug text-sumi-600">{language === "en" ? q.descEn : q.desc}</span>
            </span>
          </button>
        ))}
      </div>

      {emptyMsg && (
        <div className="card rounded-2xl border border-kin-200 bg-kin-50/60 p-5 text-body-sm leading-relaxed text-kin-700">
          <span className="mr-2 text-reading">⚠️</span>{emptyMsg}
        </div>
      )}
      {loading && <Spinner label={t.genQ2} lang={language} />}

      <Card className="!border-sumi-900 !bg-sumi-900 text-washi-50">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-jp text-caption tracking-[0.28em] text-washi-400">模擬試験</p>
            <h3 className="mt-1 text-subhead font-extrabold">{t.fullMockCta}</h3>
            <p className="mt-1.5 max-w-xl text-small text-washi-300">
              {t.fullMockBody}
            </p>
          </div>
          <Button size="lg" onClick={() => navigate("mock")}>{t.mockExamBtn}</Button>
        </div>
      </Card>
    </div>
  );
}
