import { useEffect, useMemo, useState } from "react";
import { cn } from "../utils/cn";
import { href, navigate } from "../lib/router";
import { useStore, longestStreak } from "../lib/store";
import { loadFullData } from "../lib/data";
import { LEVELS } from "../lib/types";
import { dayOffset, todayKey, LEVEL_LABEL } from "../lib/text";
import { cardStage, leechCards, memoryStats, retrievability } from "../lib/srs";
import { dayAccuracy, weakestAreas } from "../lib/stats";
import { quizModeLabel } from "../lib/study";
import { isLegacyExamKind, legacyExamLevel } from "../lib/quizKind";
import { mistakeCounts } from "../lib/deletions";
import { Bar, Button, Card, Chip, LevelBadge, Ring, SectionTitle, Spinner, Stat, Tabs } from "../components/ui";
import { ReadinessCard } from "../components/ReadinessCard";
import { ui } from "../lib/i18n";

export default function Progress() {
  const { doc, streak, levelInfo } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [tab, setTab] = useState<"overview" | "levels" | "history" | "weak">("overview");
  const [meta, setMeta] = useState<Awaited<ReturnType<typeof loadFullData>> | null>(null);

  useEffect(() => { loadFullData().then(setMeta); }, []);

  const mem = useMemo(() => memoryStats(doc.srs), [doc.srs]);
  const best = useMemo(() => longestStreak(doc.activity), [doc.activity]);
  const mistakeTally = useMemo(() => mistakeCounts(doc.mistakes), [doc.mistakes]);
  const leeches = useMemo(() => leechCards(doc.srs), [doc.srs]);

  const perLevel = useMemo(() => {
    if (!meta) return [];
    return LEVELS.map((l) => {
      const vocab = meta.vocabByLevel[l];
      const kanji = meta.kanjiByLevel[l];
      const grammar = meta.grammarByLevel[l];
      const vSeen = vocab.filter((v) => doc.srs[v.id]?.n).length;
      const vMastered = vocab.filter((v) => (doc.srs[v.id]?.st ?? 0) >= 21).length;
      const kSeen = kanji.filter((k) => doc.srs[k.k]?.n).length;
      const gDone = grammar.filter((g) => doc.grammarDone.includes(g.id)).length;
      return {
        level: l, vocab: vocab.length, vSeen, vMastered,
        kanji: kanji.length, kSeen, kMastered: kanji.filter((k) => (doc.srs[k.k]?.st ?? 0) >= 21).length,
        grammar: grammar.length, gDone,
        score: (vMastered / Math.max(1, vocab.length)) * 0.5 + (kanji.filter((k) => (doc.srs[k.k]?.st ?? 0) >= 21).length / Math.max(1, kanji.length)) * 0.3 + (gDone / Math.max(1, grammar.length)) * 0.2,
      };
    });
  }, [meta, doc.srs, doc.grammarDone]);

  // Дасгал ба шалгалтын хэсгүүдийг НЭГ жагсаалтад нэгтгэж сул талыг тодорхойлно.
  const weakKinds = useMemo(() => weakestAreas(doc.quizzes, doc.exams), [doc.quizzes, doc.exams]);

  const weakWords = useMemo(() => {
    if (!meta) return [];
    return Object.entries(doc.srs)
      .filter(([, c]) => c.l >= 2 || (c.st < 3 && c.n >= 3))
      .sort((a, b) => b[1].l - a[1].l || a[1].st - b[1].st)
      .slice(0, 24)
      .map(([id, c]) => {
        const v = meta.byId.get(id);
        const k = meta.kanjiByChar.get(id);
        return { id, card: c, word: v?.w ?? k?.k ?? id, mn: language === "en" ? (v?.en[0] ?? v?.mn?.[0] ?? k?.en[0] ?? k?.mn?.[0] ?? "") : (v?.mn?.[0] ?? v?.en[0] ?? k?.mn?.[0] ?? k?.en[0] ?? ""), kind: v ? "vocab" : "kanji" };
      });
  }, [meta, doc.srs]);

  const days = useMemo(() => {
    const out: { key: string; xp: number; min: number; reviews: number; correct: number; total: number; acc: number | null }[] = [];
    for (let i = 27; i >= 0; i--) {
      const k = dayOffset(todayKey(), -i);
      const d = doc.activity[k];
      out.push({
        key: k, xp: d?.xp ?? 0, min: d?.min ?? 0, reviews: d?.reviews ?? 0,
        correct: d?.correct ?? 0, total: d?.total ?? 0, acc: dayAccuracy(d),
      });
    }
    return out;
  }, [doc.activity]);
  /** Баганын өндрийн норм — 30 минутаас багагүй (жижиг өдөр ч харагдана). */
  const maxMin = Math.max(30, ...days.map((x) => x.min));

  if (!meta) return <Spinner label={t.calcProgress} lang={language} />;

  const totalVocab = meta.vocab.length;
  const studiedVocab = Object.values(doc.srs).filter((c) => c.n > 0).length;

  return (
    <div className="space-y-6">
      <div>
        <p className="font-jp text-caption tracking-[0.3em] text-shu-500">成績</p>
        <h1 className="mt-1 text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.progressHero}</h1>
        <p className="mt-1.5 text-body-sm text-sumi-600">
          {t.progressHeroSub}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={t.streakStat} value={`${streak} ${t.days}`} sub={t.bestStat(best)} icon="続" tone="shu" />
        <Stat label={t.studiedWords} value={studiedVocab.toLocaleString()} sub={`/ ${totalVocab.toLocaleString()} (${Math.round((studiedVocab / totalVocab) * 100)}%)`} icon="語" tone="ai" />
        <Stat label={t.totalReviewsStat} value={mem.reviews.toLocaleString()} sub={t.forgottenStat(mem.lapses)} icon="復" tone="matcha" />
        <Stat label={t.xpStat} value={doc.xp.toLocaleString()} sub={`${t.level} ${levelInfo.level} · ${levelInfo.into}/${levelInfo.need}`} icon="功" tone="kin" />
      </div>

      <ReadinessCard />

      <Tabs value={tab} onChange={setTab} items={[
        { id: "overview", label: t.tabOverview, icon: "要" },
        { id: "levels", label: t.tabLevels, icon: "階" },
        { id: "weak", label: t.tabWeak, icon: "弱", badge: weakWords.length || undefined },
        { id: "history", label: t.tabHistory, icon: "記" },
      ]} />

      {tab === "overview" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <SectionTitle jp="記憶" title={t.memAnalysis} />
            <div className="flex flex-wrap items-center gap-6">
              <Ring value={mem.retention} size={110} stroke={9} tone={mem.retention > 0.8 ? "matcha" : "kin"}>
                <div className="text-center">
                  <p className="font-mono text-lead font-extrabold leading-none tabnum">{Math.round(mem.retention * 100)}%</p>
                  <p className="mt-0.5 text-caption font-bold text-sumi-600">{t.recallUnit}</p>
                </div>
              </Ring>
              <div className="min-w-0 flex-1 space-y-3">
                {[
                  { l: t.accuracyRow2, v: mem.accuracy, tone: "matcha" as const },
                  { l: t.forgetRate, v: mem.forgettingRate, tone: "shu" as const },
                  { l: t.confidenceRow, v: mem.confidence, tone: "ai" as const },
                ].map((x) => (
                  <div key={x.l}>
                    <div className="flex justify-between text-small font-bold">
                      <span className="text-sumi-600">{x.l}</span>
                      <span className="font-mono tabnum">{Math.round(x.v * 100)}%</span>
                    </div>
                    <Bar value={x.v} tone={x.tone} className="mt-1.5" height={6} />
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-2">
              {[
                { l: t.phNew, v: Object.values(doc.srs).filter((c) => c.ph === "new").length, t: "sumi" },
                { l: t.phLearning, v: mem.learning, t: "kin" },
                { l: t.phReview, v: Object.values(doc.srs).filter((c) => c.ph === "review" && c.st < 21).length, t: "ai" },
                { l: t.masteredStat, v: mem.mastered, t: "matcha" },
              ].map((x) => (
                <div key={x.l} className="card-flat px-3 py-2.5 text-center">
                  <p className="text-caption font-bold text-sumi-600">{x.l}</p>
                  <p className={cn("mt-1 font-mono text-reading font-extrabold tabnum",
                    x.t === "matcha" ? "text-matcha-600" : x.t === "ai" ? "text-ai-600" : x.t === "kin" ? "text-kin-600" : "text-sumi-600")}>
                    {x.v.toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle jp="学習時間" title={t.activity30}
              sub={t.activity30Sub(Math.round(Object.values(doc.activity).reduce((a, d) => a + d.min, 0) / 60), Object.values(doc.activity).filter((d) => d.xp > 0).length)} />
            <div className="flex h-32 items-end gap-1" role="img" aria-label={t.activity30}>
              {days.map((d) => (
                <div key={d.key} className="group relative flex h-full flex-1 items-end">
                  {/* Идэвхгүй өдөр ч суурь баганатай — график хоосон харагдахгүй. */}
                  <div className={cn("w-full rounded-t transition-colors", d.min > 0 ? "bg-shu-500" : "bg-sumi-900/10")}
                    style={{ height: `${Math.max(3, (d.min / maxMin) * 100)}%` }} />
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-sumi-900 px-2 py-1 text-caption font-semibold text-white shadow-card group-hover:block">
                    {d.key} · {d.min} {t.minutes} · {d.reviews} {t.reviewsUnit}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-between text-caption text-sumi-600">
              <span>{t.ago30}</span>
              <span>{t.todayLbl}</span>
            </div>

            <div className="mt-5 space-y-3 border-t border-sumi-900/8 pt-4">
              {[
                { l: t.perWeek, v: days.slice(-7).reduce((a, d) => a + d.min, 0), t: t.perWeekSub },
                { l: t.perDay, v: Math.round(days.filter((d) => d.min > 0).reduce((a, d) => a + d.min, 0) / Math.max(1, days.filter((d) => d.min > 0).length)), t: t.perDaySub },
              ].map((x) => (
                <div key={x.l} className="flex items-center justify-between">
                  <span className="text-small text-sumi-600">{x.t}</span>
                  <span className="font-mono text-small font-bold tabnum">{x.v} {t.minutes}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "levels" && (
        <Card>
          <SectionTitle jp="レベル別" title={t.masteryTitle}
            sub={t.masterySub} />
          <div className="space-y-5">
            {perLevel.map((p) => (
              <div key={p.level}>
                <div className="flex flex-wrap items-center gap-3">
                  <LevelBadge level={p.level} />
                  <span className="text-body-sm font-extrabold">{LEVEL_LABEL[language][p.level]}</span>
                  <span className="font-mono text-small tabnum text-sumi-600">{t.readyPct(Math.round(p.score * 100))}</span>
                  {p.score >= 0.6 && <Chip tone="matcha">{t.masteredChip}</Chip>}
                  <div className="ml-auto flex gap-2">
                    <a href={href(`vocab?level=${p.level}`)} className="text-caption font-bold text-ai-600 underline underline-offset-4">{t.vocabLink}</a>
                  </div>
                </div>
                <Bar value={p.score} tone={p.score >= 0.6 ? "matcha" : p.score >= 0.3 ? "kin" : "shu"} className="mt-2.5" height={8} />
                <div className="mt-3 grid grid-cols-3 gap-3 text-caption">
                  {[
                    { l: t.vocab, v: `${p.vMastered}/${p.vocab}`, seen: p.vSeen },
                    { l: t.kanji, v: `${p.kMastered}/${p.kanji}`, seen: p.kSeen },
                    { l: t.grammar, v: `${p.gDone}/${p.grammar}`, seen: p.gDone },
                  ].map((x) => (
                    <div key={x.l} className="rounded-xl bg-sumi-900/[0.04] px-3 py-2.5">
                      <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{x.l}</p>
                      <p className="mt-0.5 font-mono text-small font-extrabold tabnum">{x.v}</p>
                      <p className="mt-0.5 text-caption text-sumi-600">{t.seenN(x.seen)}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "weak" && (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <Card>
            <SectionTitle jp="弱点" title={t.hardestTitle} sub={t.hardestSub} />
            {weakWords.length === 0 ? (
              <p className="text-small text-sumi-600">{t.noWeakCards}</p>
            ) : (
              <ul className="divide-y divide-sumi-900/8">
                {weakWords.map((w) => {
                  const st = cardStage(w.card);
                  return (
                    <li key={w.id} className="flex flex-wrap items-center gap-3 py-3">
                      <a href={href(w.kind === "vocab" ? "vocab" : "kanji", w.id)} className="min-w-0 flex-1">
                        <span className="font-jp text-reading font-bold">{w.word}</span>
                        <span className="ml-2.5 text-small text-sumi-600">{w.mn}</span>
                      </a>
                      <Chip tone={w.card.l > 2 ? "shu" : "kin"}>{t.lapsesN(w.card.l)}</Chip>
                      <span className="font-mono text-caption tabnum text-sumi-600">{language === "en" ? st.en : st.mn}</span>
                      <span className="font-mono text-caption tabnum text-sumi-600">{Math.round(retrievability(w.card) * 100)}%</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {weakWords.length > 0 && (
              <Button className="mt-4" onClick={() => navigate("review?mode=weak")}>{t.reviewWeakBtn}</Button>
            )}
          </Card>

          <Card>
            <SectionTitle jp="難カード" title={t.leechTitle} sub={t.leechCountLabel(leeches.length)} />
            {leeches.length > 0 ? (
              <>
                <ul className="space-y-1.5">
                  {leeches.slice(0, 5).map(([id, c]) => (
                    <li key={id} className="flex items-center justify-between gap-2 text-small">
                      <span className="min-w-0 truncate font-mono text-sumi-700">{id.replace(/^g:/, "")}</span>
                      <Chip tone="shu">{t.lapsesN(c.l)}</Chip>
                    </li>
                  ))}
                </ul>
                <Button className="mt-3 w-full" size="sm" onClick={() => navigate("review?mode=leech")}>{t.leechRescue}</Button>
              </>
            ) : (
              <p className="text-small text-sumi-600">{t.noWeakCards}</p>
            )}
          </Card>

          <Card>
            <SectionTitle jp="分野別" title={t.byKindTitle} />
            {weakKinds.length === 0 ? (
              <p className="text-small text-sumi-600">{t.byKindEmpty}</p>
            ) : (
              <div className="space-y-3.5">
                {weakKinds.map((w) => {
                  return (
                    <div key={w.kind}>
                      <div className="flex items-baseline justify-between">
                        <span className="text-small font-bold text-sumi-700">{quizModeLabel(w.kind, language)}</span>
                        <span className="font-mono text-caption font-bold tabnum text-sumi-600">
                          {Math.round(w.accuracy * 100)}% · {w.total}
                        </span>
                      </div>
                      <Bar value={w.accuracy} tone={w.accuracy >= 0.7 ? "matcha" : w.accuracy >= 0.5 ? "kin" : "shu"} className="mt-1.5" height={6} />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-5 space-y-2 border-t border-sumi-900/8 pt-4">
              <a href={href("quiz")} className="block text-small font-bold text-ai-600 underline underline-offset-4">{t.drillWeakLink}</a>
              <a href={href("mistakes")} className="block text-small font-bold text-ai-600 underline underline-offset-4">{t.mistakesLink(mistakeTally.records, mistakeTally.remaining)}</a>
            </div>
          </Card>
        </div>
      )}

      {tab === "history" && (
        <div className="space-y-5">
          <Card>
            <SectionTitle jp="最近の学習" title={t.last28} />
            <div className="overflow-x-auto">
              <table className="w-full text-small">
                <thead>
                  <tr className="border-b border-sumi-900/10 text-left text-caption uppercase tracking-wide text-sumi-600">
                    <th className="py-2">{t.thDate}</th>
                    <th className="py-2 text-right">{t.thPts}</th>
                    <th className="py-2 text-right">{t.thMin}</th>
                    <th className="py-2 text-right">{t.thNew}</th>
                    <th className="py-2 text-right">{t.thRev}</th>
                    <th className="py-2 text-right">{t.thAcc}</th>
                  </tr>
                </thead>
                <tbody>
                  {days.filter((d) => d.xp > 0).reverse().map((d) => (
                    <tr key={d.key} className="border-b border-sumi-900/6">
                      <td className="py-2 font-mono">{d.key}</td>
                      <td className="py-2 text-right font-mono tabnum">{d.xp}</td>
                      <td className="py-2 text-right font-mono tabnum">{d.min}</td>
                      <td className="py-2 text-right font-mono tabnum">{doc.activity[d.key]?.newCards ?? 0}</td>
                      <td className="py-2 text-right font-mono tabnum">{d.reviews}</td>
                      <td className="py-2 text-right font-mono tabnum">
                        {d.acc === null ? "—" : `${Math.round(d.acc * 100)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <SectionTitle jp="練習履歴" title={t.quizHistory} />
            {doc.quizzes.length === 0 ? (
              <p className="text-small text-sumi-600">{t.noQuizzes}</p>
            ) : (
              <div className="space-y-2.5">
                {doc.quizzes.slice(0, 20).map((q) => (
                  <div key={`${q.at}-${q.kind}-${q.total}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-sumi-900/8 bg-white/60 px-4 py-3">
                    <LevelBadge level={q.level} size="sm" />
                    <span className="text-small font-bold text-sumi-800">
                      {isLegacyExamKind(q.kind)
                        ? t.legacyExamRecord(legacyExamLevel(q.kind) ?? "")
                        : quizModeLabel(q.kind, language)}
                    </span>
                    <span className="font-mono text-small font-bold tabnum">{t.correctN(q.correct, q.total)}</span>
                    <span className="text-caption text-sumi-600">{q.minutes} {t.minutes}</span>
                    <span className="ml-auto text-caption text-sumi-600">
                      {new Date(q.at).toLocaleDateString(language === "en" ? "en-US" : "mn-MN")}
                    </span>
                    <Bar value={q.total > 0 ? q.correct / q.total : 0} tone={q.correct / Math.max(1, q.total) >= 0.7 ? "matcha" : q.correct / Math.max(1, q.total) >= 0.5 ? "kin" : "shu"} className="w-full sm:ml-0 sm:w-32" height={5} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <SectionTitle jp="模擬試験履歴" title={t.examHistory} />
            {doc.exams.length === 0 ? (
              <p className="text-small text-sumi-600">{t.noExams}</p>
            ) : (
              <div className="space-y-2.5">
                {doc.exams.map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-sumi-900/8 bg-white/60 px-4 py-3">
                    <LevelBadge level={e.level} size="sm" />
                    <span className="font-mono text-small font-bold tabnum">{e.total}/{e.max}</span>
                    <Chip tone={e.passed ? "matcha" : "shu"}>{e.passed ? t.passedC : t.failedC}</Chip>
                    <span className="text-caption text-sumi-600">{new Date(e.at).toLocaleDateString(language === "en" ? "en-US" : "mn-MN")}</span>
                    <Bar value={e.total / e.max} tone={e.passed ? "matcha" : "shu"} className="ml-auto w-32" height={5} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
