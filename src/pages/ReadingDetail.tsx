import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { ui } from "../lib/i18n";
import { passageById } from "../lib/data";
import { stripFurigana } from "../lib/text";
import { FuriganaToggle } from "../components/FuriganaToggle";
import { XRayText } from "../components/XRayText";
import { WordChip } from "../components/WordChip";
import { Bar, Button, Card, Chip, Empty, LevelBadge, SectionTitle, SpeakButton, Tabs } from "../components/ui";

export default function ReadingDetail({ id }: { id: string }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const passage = passageById(id);
  const [tab, setTab] = useState<"text" | "questions" | "vocab">("text");
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [showMn, setShowMn] = useState(true);
  const startRef = useRef(Date.now());

  useEffect(() => { setAnswers((passage?.questions ?? []).map(() => null)); setRevealed(false); }, [passage]);

  const correct = useMemo(
    () => (passage?.questions ?? []).reduce((a, q, i) => a + (answers[i] === q.a ? 1 : 0), 0),
    [passage, answers],
  );

  if (!passage) {
    return <Empty icon="読" title={t.lessonNotFound} sub={id} action={<Button onClick={() => navigate("reading")}>{t.backReading}</Button>} />;
  }

  const isDone = doc.readingDone.includes(id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => navigate(`reading?level=${passage.level}`)}>{t.backReading}</Button>
        <LevelBadge level={passage.level} size="sm" />
        {language === "mn" && <Chip tone="sumi">{passage.topic}</Chip>}
        <span className="text-caption text-sumi-500">{passage.minutes} {t.minutes}</span>
      </div>

      {/* Гарчиг нь үйлдлээс өмнө — mobile дээр товчнууд толгой дээрээс гардаг байсныг зассан. */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-caption font-medium tracking-[0.18em] text-shu-500">{t.termReading} · {passage.level}</p>
          <h1 className="mt-1 font-jp text-display font-extrabold leading-tight tracking-tight">{passage.titleJp}</h1>
          {language === "mn" && <p className="mt-1.5 text-body-sm font-semibold text-sumi-600">{passage.title}</p>}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowMn((v) => !v)}>{showMn ? t.hideMnBtn : t.showMnBtn}</Button>
          {isDone
            ? <Button size="sm" variant="soft">{t.doneBtn}</Button>
            : <Button size="sm" onClick={() => actions.markReading(id, passage.minutes)}>{t.markDone}</Button>}
        </div>
      </div>

      <Tabs value={tab} onChange={setTab} items={[
        { id: "text", label: t.readingTab, icon: "文" },
        { id: "questions", label: t.questionsTab, icon: "問", badge: passage.questions.length || undefined },
        { id: "vocab", label: t.readingVocabTab, icon: "語", badge: passage.glossary.length || undefined },
      ]} />

      {tab === "text" && (
        <Card className="p-0">
          {/* Утас дээр тайлбар нь товчтой наалдахгүйн тулд өөрийн мөрөндөө гарна. */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-sumi-900/8 px-5 py-3">
            <p className="min-w-0 basis-full text-caption font-bold leading-relaxed text-sumi-500 sm:flex-1 sm:basis-auto">
              {t.tapWordHint}
            </p>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <FuriganaToggle />
              <SpeakButton text={passage.body.map(stripFurigana).join("。")} className="!h-8 !w-8" />
            </div>
          </div>
          {/* Мөрийн зайг `.prose-jp` (2.35) удирдана — фуриганатай нягт ханз. */}
          <div className="prose-jp p-6 sm:p-9">
            {passage.body.map((para, i) => (
              <div key={i} className="font-jp text-reading text-sumi-900">
                <XRayText text={para} showFurigana={doc.profile.furigana} />
              </div>
            ))}
          </div>
          {passage.source && (
            <p className="border-t border-sumi-900/8 px-6 py-3 text-caption text-sumi-500">{t.srcPre} {passage.source}</p>
          )}
        </Card>
      )}

      {tab === "questions" && (
        <Card>
          <SectionTitle jp="質問" title={t.questionsTitle2} sub={t.questionsSub2} />
          <div className="space-y-5">
            {passage.questions.map((q, qi) => (
              <div key={qi} className="rounded-2xl border border-sumi-900/10 bg-white/60 p-4">
                <p className="text-body font-bold text-sumi-900">
                  <span className="mr-2 font-mono text-sumi-400">{qi + 1}.</span>{q.q}
                </p>
                {q.mn && <p className="mt-1 text-small text-sumi-500">{q.mn}</p>}
                <div className="mt-3 space-y-2">
                  {q.opts.map((o, oi) => {
                    const picked = answers[qi] === oi;
                    const isRight = oi === q.a;
                    return (
                      <button key={oi} onClick={() => !revealed && setAnswers((a) => { const n = a.slice(); n[qi] = oi; return n; })}
                        className={cn("flex w-full items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left text-body-sm font-semibold transition",
                          revealed && isRight ? "border-matcha-400 bg-matcha-50"
                            : revealed && picked ? "border-shu-400 bg-shu-50"
                              : picked ? "border-ai-400 bg-ai-50" : "border-sumi-900/10 bg-white/70 hover:border-ai-300")}>
                        <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-caption font-bold",
                          revealed && isRight ? "bg-matcha-500 text-white" : picked ? "bg-ai-500 text-white" : "bg-sumi-900/6 text-sumi-500")}>
                          {String.fromCharCode(65 + oi)}
                        </span>
                        {o}
                      </button>
                    );
                  })}
                </div>
                {revealed && q.why && (
                  <p className="mt-3 rounded-xl bg-sumi-900/[0.045] px-3.5 py-2.5 text-small leading-relaxed text-sumi-600">
                    {q.why}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {!revealed ? (
                              <Button
                  onClick={() => {
                    setRevealed(true);
                    /* Уншлагын буруу хариултыг Алдааны дэвтэрт автоматаар бүртгэнэ. */
                    const wrong = passage.questions
                      .map((q, qi) => {
                        const picked = answers[qi];
                        if (picked === null || picked === q.a) return null;
                        return {
                          id: `r-${passage.id}-${qi}`,
                          kind: "reading",
                          level: passage.level,
                          prompt: q.q,
                          answer: q.opts[q.a] ?? "",
                          given: q.opts[picked] ?? "—",
                          note: q.why,
                          section: "reading" as const,
                          source: "reading" as const,
                          options: q.opts.slice(0, 4),
                          answerIndex: q.a,
                          explain: q.why,
                        };
                      })
                      .filter((m): m is NonNullable<typeof m> => !!m);
                    if (wrong.length) actions.addMistakes(wrong);
                  }}
                  disabled={answers.every((a) => a === null)}
                >
                  {t.checkAnswers}
                </Button>
            ) : (
              <>
                <Chip tone={correct === passage.questions.length ? "matcha" : correct / passage.questions.length > 0.6 ? "kin" : "shu"}>
                  {t.correctN(correct, passage.questions.length)}
                </Chip>
                <Button variant="outline" onClick={() => { setAnswers(passage.questions.map(() => null)); setRevealed(false); }}>{t.retake}</Button>
                {!isDone && <Button onClick={() => actions.markReading(id, passage.minutes)}>{t.finishLesson}</Button>}
              </>
            )}
          </div>
          {revealed && (
            <div className="mt-4">
              <Bar value={correct / passage.questions.length} tone={correct / passage.questions.length > 0.6 ? "matcha" : "kin"} />
              <p className="mt-2 text-caption text-sumi-500">
                {t.spentLabel} {Math.max(1, Math.round((Date.now() - startRef.current) / 60000))} {t.minutes}
              </p>
            </div>
          )}
        </Card>
      )}

      {tab === "vocab" && (
        <Card>
          <SectionTitle jp="語彙" title={t.lessonVocab} sub={t.readingVocabSub} />
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {passage.glossary.map((g, i) => (
              <WordChip key={i} word={{ w: g.w, r: g.r, mn: g.mn }} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
