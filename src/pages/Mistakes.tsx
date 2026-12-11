import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import { LEVELS, type Level } from "../lib/types";
import { LEVEL_LABEL, stripFurigana } from "../lib/text";
import { navigate, useQuery } from "../lib/router";
import type { Mistake, MistakeReason, MistakeSection } from "../lib/doc";
import {
  activeMistakes, buildRetestQuestions, mistakePasses, srsKeysToAdd, PASS_TARGET,
} from "../lib/mistakes";
import { leechCards } from "../lib/srs";
import { Button, Card, Chip, Empty, LevelBadge, PageHeader, Select } from "../components/ui";
import { XRayText } from "../components/XRayText";
import { QuizRunner } from "../components/QuizRunner";
import { GrammarContrastBlock } from "../components/GrammarContrast";
import { mistakeCounts } from "../lib/deletions";
import { ui } from "../lib/i18n";

const SECTION_KEY: Record<MistakeSection, "sectionVocab" | "sectionKanji" | "sectionGrammar" | "sectionReading" | "sectionListening"> = {
  vocab: "sectionVocab", kanji: "sectionKanji", grammar: "sectionGrammar", reading: "sectionReading", listening: "sectionListening",
};

const SOURCE_KEY: Record<string, "sourceQuiz" | "sourceExam" | "sourceSprint" | "sourceReading" | "sourceListening" | "sourceSrs"> = {
  quiz: "sourceQuiz", exam: "sourceExam", sprint: "sourceSprint", reading: "sourceReading", listening: "sourceListening", srs: "sourceSrs",
};

const REASON_KEY: Record<MistakeReason, "reasonVocab" | "reasonGrammar" | "reasonKanji" | "reasonTime" | "reasonListening"> = {
  vocab: "reasonVocab", grammar: "reasonGrammar", kanji: "reasonKanji", time: "reasonTime", listening: "reasonListening",
};

export default function Mistakes() {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const { query } = useQuery();
  const [lv, setLv] = useState<Level | "all">("all");
  const [kind, setKind] = useState<string>("all");
  const [section, setSection] = useState<MistakeSection | "all">((query.section as MistakeSection) || "all");
  const [reason, setReason] = useState<MistakeReason | "all">("all");
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [retest, setRetest] = useState<ReturnType<typeof buildRetestQuestions> | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const all = doc.mistakes;
  const active = useMemo(() => activeMistakes(all), [all]);
  const kinds = useMemo(() => Array.from(new Set(all.map((m) => m.kind))), [all]);
  const list = useMemo(
    () => activeMistakes(all, { section, reason, level: lv }).filter((m) => kind === "all" || m.kind === kind),
    [all, section, reason, lv, kind],
  );
  const counts = mistakeCounts(list);
  const retestable = useMemo(() => buildRetestQuestions(all), [all]);
  const srs = useMemo(() => srsKeysToAdd(all, doc.srs), [all, doc.srs]);
  const leeches = useMemo(() => leechCards(doc.srs), [doc.srs]);

  const addAllSrs = () => {
    if (!srs.added.length) { setNotice(t.srsNothing); return; }
    for (const e of srs.added) actions.queueSrs(e.key, e.level);
    setNotice(t.srsAdded(srs.added.length, srs.skipped));
  };

  const sectionLabel = (m: Mistake) => {
    const s = m.section ?? "vocab";
    return (t as unknown as Record<string, string>)[SECTION_KEY[s]];
  };

  if (retest) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Button variant="ghost" size="sm" onClick={() => setRetest(null)}>← {t.mistakesTitle}</Button>
        <QuizRunner
          questions={retest}
          options={{
            reveal: true,
            title: t.retestBtn,
            mistakeSource: "quiz",
            sectionLabel: (q) => q.section ?? "",
          }}
          onClose={() => setRetest(null)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        jp="誤答"
        title={t.mistakesTitle}
        sub={t.mistakesSub}
        actions={
          all.length > 0 ? (
            <>
              {retestable.length > 0 && (
                <Button onClick={() => setRetest(retestable)}>{t.retestBtn} ({retestable.length})</Button>
              )}
              <Button variant="outline" onClick={addAllSrs}>{t.addAllSrs}</Button>
              <Button variant="ghost" onClick={() => { if (confirm(t.clearConfirm)) actions.clearMistakes(); }}>{t.clearAll}</Button>
            </>
          ) : undefined
        }
      />

      {notice && (
        <p className="mb-4 rounded-xl border border-matcha-200 bg-matcha-50 px-4 py-2.5 text-small font-bold text-matcha-700">
          {notice}
        </p>
      )}

      {all.length === 0 ? (
        <Empty icon="誤" title={t.emptyMistakes} sub={t.emptyMistakesSub} action={
          <div className="flex flex-col items-center gap-3">
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => navigate("quiz")}>{t.startDrill}</Button>
              <Button variant="outline" onClick={() => navigate("mock")}>{t.mockHero}</Button>
            </div>
            <ol className="mt-1 max-w-sm space-y-1 text-left text-small text-sumi-600">
              <li>1. {t.mistakeStep1}</li>
              <li>2. {t.mistakeStep2}</li>
              <li>3. {t.mistakeStep3}</li>
            </ol>
          </div>
        } />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-small font-bold text-sumi-600">{t.bankSummary(active.length, list.reduce((a, m) => a + m.count, 0))}</span>
            {leeches.length > 0 && (
              <Chip tone="kin">{t.leechCountLabel(leeches.length)}</Chip>
            )}
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => navigate("progress")}>{t.progress} →</Button>
          </div>

          <div className="mb-5 flex flex-wrap items-center gap-2">
            <Select<Level | "all">
              value={lv}
              onChange={setLv}
              options={[{ id: "all", label: t.allLevels }, ...LEVELS.map((l) => ({ id: l, label: `${l} · ${LEVEL_LABEL[language][l]}` }))]}
            />
            <Select<MistakeSection | "all">
              value={section}
              onChange={setSection}
              options={[
                { id: "all", label: t.allSections },
                { id: "vocab", label: t.sectionVocab }, { id: "kanji", label: t.sectionKanji },
                { id: "grammar", label: t.sectionGrammar }, { id: "reading", label: t.sectionReading },
                { id: "listening", label: t.sectionListening },
              ]}
            />
            <Select<MistakeReason | "all">
              value={reason}
              onChange={setReason}
              options={[
                { id: "all", label: t.allReasons },
                ...(Object.keys(REASON_KEY) as MistakeReason[]).map((r) => ({ id: r, label: t[REASON_KEY[r]] })),
              ]}
            />
            <Select<string>
              value={kind}
              onChange={setKind}
              options={[{ id: "all", label: t.allKinds }, ...kinds.map((k) => ({ id: k, label: k }))]}
            />
            <span className="ml-auto text-small text-sumi-600 tabnum">{t.mistakeCountsLabel(counts.records, counts.remaining)}</span>
          </div>

          {leeches.length > 0 && (
            <Card className="mb-4 border-kin-200 bg-kin-50/60 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-kin-500 font-mincho text-reading font-bold text-white">難</span>
                <div className="min-w-0 flex-1">
                  <p className="text-small font-extrabold text-kin-700">{t.leechTitle}</p>
                  <p className="mt-0.5 text-caption text-sumi-600">{t.leechCountLabel(leeches.length)} · {t.leechRescue}</p>
                </div>
                <Button size="sm" onClick={() => navigate("review?mode=leech")}>{t.leechRescue}</Button>
              </div>
            </Card>
          )}

          {list.length === 0 ? (
            <p className="rounded-xl border border-dashed border-sumi-900/15 bg-sumi-900/[0.02] px-4 py-6 text-center text-small text-sumi-600">
              {t.debriefNone}
            </p>
          ) : (
            <div className="space-y-3">
              {list.map((m) => {
                const open = !!reveal[m.id];
                const passes = mistakePasses(m);
                const sec = (m.section ?? "vocab") as MistakeSection;
                return (
                  <Card key={m.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <LevelBadge level={m.level} size="sm" />
                      <Chip tone="sumi">{sectionLabel(m)}</Chip>
                      <Chip tone="sumi">{m.kind}</Chip>
                      {m.source && <Chip tone="ai">{(t as unknown as Record<string, string>)[SOURCE_KEY[m.source]]}</Chip>}
                      {m.count > 1 && <Chip tone="shu">×{m.count}</Chip>}
                      <span className="ml-auto font-mono text-caption text-sumi-600 tabnum">
                        {new Date(m.at).toLocaleDateString(language === "en" ? "en-US" : "mn-MN")}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-caption font-bold text-sumi-600">{t.passesN(passes)}</span>
                      {Array.from({ length: PASS_TARGET }, (_, i) => (
                        <span key={i} className={`h-2 w-4 rounded-full ${i < passes ? "bg-matcha-500" : "bg-sumi-900/12"}`} aria-hidden />
                      ))}
                    </div>

                    <div className="mt-3 text-body font-bold text-sumi-900">
                      <XRayText text={m.prompt} showFurigana={false} />
                    </div>

                    {open ? (
                      <div className="mt-3 space-y-1.5 rounded-xl bg-matcha-50/60 px-4 py-3 text-body-sm">
                        <p className="text-sumi-600">{t.yourAnswerLabel} <span className="font-semibold text-shu-700">{stripFurigana(m.given)}</span></p>
                        <p className="text-sumi-900">{t.correctLabel} <span className="font-bold text-matcha-600">{stripFurigana(m.answer)}</span></p>
                        {(m.explain || m.note) && <p className="pt-1 text-small leading-relaxed text-sumi-600">{m.explain ?? m.note}</p>}
                      </div>
                    ) : (
                      <button
                        onClick={() => setReveal((r) => ({ ...r, [m.id]: true }))}
                        className="mt-3 min-h-11 rounded-xl border border-dashed border-sumi-900/20 px-4 py-2.5 text-small font-bold text-sumi-600 hover:border-shu-300 hover:text-shu-700"
                      >
                        {t.showAnswer}
                      </button>
                    )}

                    <div className="mt-3">
                      <p className="text-caption font-bold text-sumi-600">{t.reasonPrompt}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {(Object.keys(REASON_KEY) as MistakeReason[]).map((r) => (
                          <button
                            key={r}
                            onClick={() => actions.setMistakeReason(m.id, m.reason === r ? undefined : r)}
                            aria-pressed={m.reason === r}
                            className={`min-h-11 rounded-lg border px-2.5 text-caption font-bold transition ${
                              m.reason === r
                                ? "border-kin-400 bg-kin-50 text-kin-700"
                                : "border-sumi-900/10 bg-white/70 text-sumi-600 hover:border-kin-300"
                            }`}
                          >
                            {t[REASON_KEY[r]]}
                          </button>
                        ))}
                      </div>
                    </div>

                    {open && sec === "grammar" && <GrammarContrastBlock grammarId={m.id} className="mt-3" />}

                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="soft" onClick={() => actions.resolveMistake(m.id)}>{t.gotIt} (+1)</Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
