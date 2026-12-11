import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { ui } from "../lib/i18n";
import { loadListeningLibrary } from "../lib/data";
import type { ListeningLibrary } from "../lib/ttsLesson";
import {
  LISTENING_MODES, effectiveStatus, modeVisible, scoreQuiz, type ListeningMode,
} from "../lib/ttsLesson";
import { XRayText } from "../components/XRayText";
import { TtsPlayer, useLessonPlayer } from "../components/TtsPlayer";
import { WordChip } from "../components/WordChip";
import { GateBadge } from "./ListeningList";
import { Button, Card, Chip, Empty, LevelBadge, SectionTitle, Spinner } from "../components/ui";

export default function ListeningDetail({ id }: { id: string }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [lib, setLib] = useState<ListeningLibrary | null>(null);
  const [missing, setMissing] = useState(false);
  const [mode, setMode] = useState<ListeningMode>("translation");
  const [showFurigana, setShowFurigana] = useState(doc.profile.furigana);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [audioFinished, setAudioFinished] = useState(false);

  useEffect(() => {
    loadListeningLibrary().then(setLib).catch(() => setMissing(true));
  }, []);

  const lesson = useMemo(() => lib?.lessons.find((l) => l.id === id) ?? null, [lib, id]);
  const player = useLessonPlayer(lesson, () => setAudioFinished(true));
  const seen = modeVisible(mode);
  const allAnswered = answers.length > 0 && answers.every((a) => a !== null);
  const score = lesson ? scoreQuiz(answers, lesson.questions) : { correct: 0, total: 0, pct: 0, passed: false };
  const isDone = doc.listeningDone.includes(id);

  useEffect(() => {
    setAnswers(lesson ? lesson.questions.map(() => null) : []);
    setAudioFinished(false);
  }, [lesson]);

  /* Хичээл дууссан = бүх асуултад хариулсан эсвэл аудио бүрэн сонссон. */
  useEffect(() => {
    if (!lesson) return;
    if ((allAnswered || audioFinished) && !doc.listeningDone.includes(lesson.id)) {
      actions.markListening(lesson.id, lesson.minutes);
    }
  }, [lesson, allAnswered, audioFinished, doc.listeningDone, actions]);

  if (missing) {
    return <Empty icon="聴" title={t.lessonNotFound} sub="npm run listening:build ажиллуулна уу." action={<Button onClick={() => navigate("listening")}>{t.backListening}</Button>} />;
  }
  if (!lib) return <Spinner />;
  if (!lesson) {
    return <Empty icon="聴" title={t.lessonNotFound} sub={id} action={<Button onClick={() => navigate("listening")}>{t.backListening}</Button>} />;
  }

  const status = effectiveStatus(lesson, lib.gate);
  const answeredCount = answers.filter((a) => a !== null).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => navigate(`listening?level=${lesson.level}`)}>{t.backListening}</Button>
        <LevelBadge level={lesson.level} size="sm" />
        <Chip tone="sumi">{lesson.topic}</Chip>
        <Chip tone="ai">TTS</Chip>
        <span className="text-caption text-sumi-500">~{Math.max(1, Math.ceil(lesson.durationSec / 60))} {t.minutes}</span>
        <div className="ml-auto">
          {isDone ? <Chip tone="matcha">✓ Дуусгасан</Chip> : <span className="text-caption text-sumi-400">Асуултад хариулбал дуусна</span>}
        </div>
      </div>

      <div className="min-w-0">
        <p className="font-jp text-caption tracking-[0.3em] text-shu-500">聴解 · {lesson.level}</p>
        <h1 className="mt-1 font-jp text-title font-extrabold leading-tight tracking-tight">{lesson.titleJp}</h1>
        <p className="mt-1.5 text-body-sm font-semibold text-sumi-600">{lesson.titleMn}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <GateBadge status={status} />
          <span className="text-caption text-sumi-500">
            Golden Set: {lesson.gate.approved}/{lesson.gate.refs} үг хүнээр батлагдсан
            {status !== "verified" && " — энэ хичээл батлагдсан гэж тооцогдохгүй"}
          </span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5">
          <Card className="p-0">
            <div className="border-b border-sumi-900/8 p-4">
              <TtsPlayer lesson={lesson} player={player} blind={mode === "blind"} />
            </div>

            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <div className="flex flex-wrap gap-1 rounded-xl bg-sumi-900/5 p-1" role="tablist" aria-label="Сурах горим">
                {LISTENING_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={mode === m.id}
                    onClick={() => setMode(m.id)}
                    className={cn(
                      "min-h-11 rounded-lg px-3 text-small font-bold transition sm:min-h-9",
                      mode === m.id ? "bg-white text-sumi-900 shadow-sm" : "text-sumi-500 hover:text-sumi-800",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {seen.jp && (
                <Button size="sm" variant="outline" onClick={() => setShowFurigana((v) => !v)}>
                  {showFurigana ? "かなを隠す" : "ふりがな"}
                </Button>
              )}
              {mode === "blind" && (
                <Button size="sm" variant="soft" onClick={() => setMode("script")}>Скрипт харах</Button>
              )}
            </div>

            {seen.jp ? (
              <div className="space-y-2 p-4 pt-0">
                {lesson.lines.map((line, i) => {
                  const active = player.index === i;
                  return (
                    <div
                      key={i}
                      className={cn(
                        "flex min-w-0 items-start gap-2.5 rounded-xl border p-3 transition",
                        active ? "border-ai-300 bg-ai-50/60" : "border-sumi-900/8 bg-white/60",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => player.playFrom(i)}
                        aria-label={`${i + 1}-р мөрийг тоглуулах`}
                        className={cn(
                          "mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-lg border text-caption transition",
                          active && player.playing
                            ? "border-shu-400 bg-shu-500 text-white"
                            : "border-sumi-900/10 bg-white text-sumi-500 hover:border-ai-400 hover:text-ai-600",
                        )}
                      >
                        {active && player.playing ? "❚❚" : "🔊"}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-body leading-relaxed text-sumi-900">
                          <XRayText text={line.furigana ?? line.jp} showFurigana={showFurigana} />
                        </div>
                        {seen.mn && <p className="mt-1 text-small font-semibold text-sumi-600">{line.mn}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="px-4 pb-4">
                <div className="rounded-xl border border-dashed border-sumi-900/15 bg-white/50 px-3 py-6 text-center">
                  <p className="font-jp text-[1.8rem] tracking-[0.4em] text-sumi-300">？？？</p>
                  <p className="mt-2 text-small text-sumi-500">Скрипт нуугдсан — сонсоод утгыг таана уу.</p>
                </div>
              </div>
            )}
          </Card>

          <Card>
            <SectionTitle
              jp="質問"
              title={t.compQuestions}
              sub="Сонссоны дараа хариулна уу — сонголт бүрийн дараа тайлбар шууд гарна."
              right={<Chip tone="sumi">問 {answeredCount}/{lesson.questions.length}</Chip>}
            />
            <div className="space-y-5">
              {lesson.questions.map((q, qi) => {
                const picked = answers[qi] ?? null;
                const answered = picked !== null;
                return (
                  <div key={qi} className="min-w-0 rounded-2xl border border-sumi-900/10 bg-white/60 p-4">
                    <p className="text-body font-bold text-sumi-900">
                      <span className="mr-2 font-mono text-sumi-400">{qi + 1}.</span>{q.q}
                    </p>
                    {q.mn && <p className="mt-1 text-small text-sumi-500">{q.mn}</p>}
                    <div className="mt-3 space-y-2">
                      {q.opts.map((o, oi) => {
                        const right = oi === q.a;
                        return (
                          <button
                            key={oi}
                            type="button"
                            disabled={answered}
                            onClick={() => {
                              setAnswers((a) => {
                                const next = a.slice();
                                while (next.length < lesson.questions.length) next.push(null);
                                next[qi] = oi;
                                return next;
                              });
                              /* Буруу сонголтыг Алдааны дэвтэрт бүртгэнэ. */
                              if (oi !== q.a) {
                                actions.addMistakes([{
                                  id: `listen-${lesson.id}-${qi}`,
                                  kind: "listening",
                                  level: lesson.level,
                                  prompt: q.q,
                                  answer: q.opts[q.a] ?? "",
                                  given: q.opts[oi] ?? "—",
                                  note: q.why ?? undefined,
                                  section: "listening",
                                  source: "listening",
                                  options: q.opts.slice(0, 4),
                                  answerIndex: q.a,
                                  explain: q.why ?? undefined,
                                }]);
                              }
                            }}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left text-body-sm font-semibold transition",
                              answered && right ? "border-matcha-400 bg-matcha-50"
                                : answered && picked === oi ? "border-shu-400 bg-shu-50"
                                  : answered ? "border-sumi-900/8 bg-white/50 opacity-70"
                                    : "border-sumi-900/10 bg-white/70 hover:border-ai-300",
                            )}
                          >
                            <span className={cn(
                              "grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-caption font-bold",
                              answered && right ? "bg-matcha-500 text-white"
                                : answered && picked === oi ? "bg-shu-500 text-white"
                                  : "bg-sumi-900/6 text-sumi-500",
                            )}>
                              {String.fromCharCode(65 + oi)}
                            </span>
                            {o}
                          </button>
                        );
                      })}
                    </div>
                    {answered && q.why && (
                      <p className="mt-3 rounded-xl bg-sumi-900/[0.045] px-3.5 py-2.5 text-small leading-relaxed text-sumi-600">
                        {picked === q.a ? "✓ Зөв. " : "✗ Буруу. "}{q.why}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              {allAnswered ? (
                <>
                  <Chip tone={score.passed ? "matcha" : "kin"}>{score.correct}/{score.total} зөв</Chip>
                  {isDone && <Chip tone="matcha">✓ Өнөөдрийн зорилгод бүртгэгдсэн</Chip>}
                  <Button variant="outline" onClick={() => { setAnswers(lesson.questions.map(() => null)); }}>{t.retake}</Button>
                  <a href={href("listening")} className="text-small font-bold text-ai-600 underline underline-offset-4">
                    {t.moreListeningLink}
                  </a>
                </>
              ) : (
                <p className="text-caption text-sumi-500">Бүх асуултад хариулбал хичээл дуусч, өдрийн зорилгод бүртгэгдэнэ.</p>
              )}
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-5">
          <Card>
            <p className="text-small font-extrabold">{t.lessonWords}</p>
            <p className="mt-1 text-caption leading-relaxed text-sumi-500">
              Дарж утгыг хараад <strong>+ SRS-д нэмэх</strong>. Ногоон цэг = Phase 2-оор хүнээр батлагдсан үг.
            </p>
            <div className="mt-3 space-y-2">
              {lesson.vocab.map((v) => (
                <WordChip key={v.id} word={{ id: v.id, w: v.w, r: v.r, mn: v.mn, lvl: v.lvl, approved: v.approved }} showGate />
              ))}
            </div>
            <p className="mt-3 rounded-xl bg-sumi-900/[0.04] px-3 py-2 text-caption leading-relaxed text-sumi-500">
              {lesson.gate.approved}/{lesson.gate.refs} үг хүнээр батлагдсан. Баталгаажаагүй үгийг SRS-д нэмж болно —
              энэ нь контентыг «батлагдсан» болгохгүй.
            </p>
          </Card>

          <Card>
            <p className="text-small font-extrabold">{t.nextSteps}</p>
            <div className="mt-3 space-y-2">
              <a href={href("reading")} className="block text-small font-bold text-ai-600 underline underline-offset-4">{t.readingLessonLink}</a>
              <a href={href("listening")} className="block text-small font-bold text-ai-600 underline underline-offset-4">{t.moreListeningLink}</a>
              <a href={href("review")} className="block text-small font-bold text-ai-600 underline underline-offset-4">{t.reviewBtn} →</a>
            </div>
            <p className="mt-3 text-caption text-sumi-400">
              Дуу хоолой: {lesson.lines.some((l) => l.audioSrc)
                ? "студийн MP3 (Nanami · Keita)"
                : typeof window !== "undefined" && "speechSynthesis" in window
                  ? "хөтчийн ja-JP TTS"
                  : "дэмжигдэхгүй"}
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
