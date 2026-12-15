import { Fragment, useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { ACHIEVEMENTS, rankOf, RANKS } from "../lib/gamification";
import { dayOffset, todayKey } from "../lib/text";
import { Bar, Card, Chip, Ring, SectionTitle } from "../components/ui";
import { ui } from "../lib/i18n";

type BadgeFilter = "all" | "unlocked" | "progress" | "locked";

export default function Achievements() {
  const { doc, inputs, streak, levelInfo, unlocked } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const rank = rankOf(levelInfo.level);
  const unlockedIds = new Set(unlocked.map((u) => u.id));
  const [filter, setFilter] = useState<BadgeFilter>("all");

  const days = Object.entries(doc.activity).filter(([, d]) => d.xp > 0).map(([k]) => k).sort();

  const isUnlocked = (a: (typeof ACHIEVEMENTS)[number]) => {
    const p = a.progress(inputs);
    return unlockedIds.has(a.id) || p >= 1;
  };

  const filteredBadges = ACHIEVEMENTS.filter((a) => {
    const p = a.progress(inputs);
    const got = isUnlocked(a);
    if (filter === "unlocked") return got;
    if (filter === "progress") return !got && p > 0;
    if (filter === "locked") return !got && p === 0;
    return true;
  });

  const badgeCounts = {
    all: ACHIEVEMENTS.length,
    unlocked: ACHIEVEMENTS.filter((a) => isUnlocked(a)).length,
    progress: ACHIEVEMENTS.filter((a) => { const p = a.progress(inputs); return !isUnlocked(a) && p > 0; }).length,
    locked: ACHIEVEMENTS.filter((a) => { const p = a.progress(inputs); return !isUnlocked(a) && p === 0; }).length,
  };

  // 12 долоо хоногийн дулааны зураг: 7 мөр × 12 багана.
  const weekStarts = Array.from({ length: 12 }, (_, w) => dayOffset(todayKey(), -(83 - w * 7)));
  const weekdayLabels = language === "en"
    ? ["Sun", "", "Tue", "", "Thu", "", "Sat"]
    : ["Ня", "", "Мя", "", "Пү", "", "Бя"];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-title font-extrabold leading-tight tracking-tight sm:text-display">{t.termAchievements}</h1>
        <p className="mt-1.5 text-body-sm text-sumi-600">
          {unlocked.length} / {ACHIEVEMENTS.length} {t.unlockedUnit} · {t.level} {levelInfo.level} · {language === "en" ? rank.en : rank.mn} ({rank.jp})
        </p>
      </div>

      <Card className="overflow-hidden bg-sumi-900 p-0 text-washi-50">
        <div className="seigaiha relative p-6">
          <div className="relative flex flex-wrap items-center gap-6">
            <Ring value={levelInfo.pct} size={104} stroke={9} tone="shu" track="rgba(255,255,255,0.1)">
              <div className="text-center">
                <p className="font-mono text-title font-extrabold leading-none tabnum">{levelInfo.level}</p>
                <p className="mt-0.5 text-caption text-washi-400">{t.levelChip}</p>
              </div>
            </Ring>
            <div className="min-w-0 flex-1">
              <p className="font-mincho text-display font-bold leading-none" aria-hidden>{rank.jp}</p>
              <p className="mt-1.5 text-small text-washi-300">{language === "en" ? rank.en : rank.mn} · {doc.xp.toLocaleString()} {t.pointsUnit2}</p>
              <div className="mt-3 max-w-sm">
                <Bar value={levelInfo.pct} tone="shu" />
                <p className="mt-1.5 text-caption text-washi-400">
                  {t.nextLevelIn(levelInfo.need - levelInfo.into)}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
              {[
                { l: t.statStreak, v: `${streak}` },
                { l: t.statActiveDays, v: `${days.length}` },
                { l: t.statReviews, v: `${inputs.reviews}` },
                { l: t.statMinutes, v: `${inputs.minutes}` },
              ].map((x) => (
                <div key={x.l} className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5">
                  <p className="text-caption font-bold uppercase tracking-wide text-washi-400">{x.l}</p>
                  <p className="mt-1 font-mono text-reading font-extrabold tabnum">{x.v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle jp="称号" title={t.ranksTitle} sub={t.ranksSub} />
        <div className="flex flex-wrap gap-2">
          {RANKS.map((r, i) => {
            const lvl = i * 6 + 1;
            const reached = levelInfo.level >= lvl;
            return (
              <div key={r} className={cn("flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5",
                reached ? "border-kin-200 bg-kin-50" : "border-sumi-900/8 bg-white/50 opacity-55")}>
                <span className={cn("grid h-8 w-8 place-items-center rounded-lg font-mincho text-body font-bold",
                  reached ? "bg-kin-500 text-white" : "bg-sumi-900/6 text-sumi-400")}>{r}</span>
                <div>
                  <p className="text-small font-bold">{t.rankN(i + 1)}</p>
                  <p className="font-mono text-caption text-sumi-600">{t.levelNPlus(lvl)}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle jp="バッジ" title={t.badgesTitle} sub={t.badgesSub(ACHIEVEMENTS.length)} />
        <div className="flex flex-wrap gap-1.5">
          {([
            ["all", t.badgeFilterAll, badgeCounts.all],
            ["unlocked", t.badgeFilterUnlocked, badgeCounts.unlocked],
            ["progress", t.badgeFilterProgress, badgeCounts.progress],
            ["locked", t.badgeFilterLocked, badgeCounts.locked],
          ] as const).map(([id, label, n]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={cn("rounded-lg px-2.5 py-1.5 text-caption font-bold transition",
                filter === id ? "bg-sumi-900 text-white" : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900")}
            >
              {label} {n}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredBadges.map((a) => {
          const p = a.progress(inputs);
          const got = isUnlocked(a);
          const at = doc.achievements[a.id];
          const targetStr = a.target ? a.target(inputs, language) : "";
          const targetNum = parseInt(targetStr.replace(/[^\d]/g, ""), 10) || 0;
          const currentNum = targetNum > 0 ? Math.min(targetNum, Math.round(p * targetNum)) : 0;
          return (
            <div key={a.id} className={cn("card flex items-start gap-3.5 p-4 transition",
              got ? "border-kin-200 bg-kin-50/40" : "opacity-90")}>
              <span className={cn("relative grid h-12 w-12 shrink-0 place-items-center rounded-xl font-mincho text-subhead font-bold",
                got ? "bg-kin-500 text-white" : "bg-sumi-900/6 text-sumi-400 grayscale")}>
                {a.icon}
                {!got && (
                  <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-sumi-900 text-[10px] text-white">
                    🔒
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-body-sm font-extrabold">{language === "en" ? a.titleEn : a.title}</p>
                  {got && <Chip tone="matcha">✓</Chip>}
                </div>
                <p className="mt-0.5 text-caption leading-snug text-sumi-600">{language === "en" ? a.descEn : a.desc}</p>
                {!got && (
                  <div className="mt-2">
                    <Bar value={p} tone="kin" height={5} />
                    <p className="mt-1 font-mono text-caption text-sumi-600">
                      {targetNum > 0 ? `${currentNum}/${targetNum} · ` : ""}{Math.round(p * 100)}%
                    </p>
                  </div>
                )}
                {got && at && (
                  <p className="mt-1.5 text-caption text-kin-600">
                    {t.unlockedAt(new Date(at).toLocaleDateString(language === "en" ? "en-US" : "mn-MN"))}
                  </p>
                )}
                {got && !at && (
                  <p className="mt-1.5 font-mono text-caption text-sumi-600">
                    {targetNum > 0 ? `${targetNum}/${targetNum} · 100%` : "100%"}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Card>
        <SectionTitle jp="連続記録" title={t.streakRecordTitle} sub={t.streakRecordSub} />
        <div className="overflow-x-auto">
          <div className="inline-grid grid-cols-[auto_repeat(12,minmax(0,1fr))] gap-1">
            <div />
            {weekStarts.map((w, i) => {
              const d = new Date(w);
              // Chromium mn-MN locale нь сарын товчлолыг англиар (Sep, Oct…) буцаадаг тул MN-д гараар бичнэ.
              const label = language === "en"
                ? d.toLocaleString("en-US", { month: "short" })
                : `${d.getMonth() + 1}-р`;
              return <span key={i} className="text-center text-caption text-sumi-600">{label}</span>;
            })}
            {weekdayLabels.map((lab, row) => (
              <Fragment key={`r-${row}`}>
                <span className="pr-1 text-right text-caption leading-4 text-sumi-600">{lab}</span>
                {Array.from({ length: 12 }, (_, col) => {
                  const i = col * 7 + row;
                  const k = dayOffset(todayKey(), -(83 - i));
                  const d = doc.activity[k];
                  const minutes = d?.min ?? 0;
                  const level = minutes > 0 ? minutes : (d?.xp ?? 0) > 0 ? 10 : 0;
                  return (
                    <span
                      key={k}
                      title={`${k} · ${minutes} ${t.minutes ?? "мин"}`}
                      className={cn("aspect-square w-4 rounded-[3px]",
                        level === 0 ? "bg-sumi-900/10" : level < 10 ? "bg-matcha-200" : level < 30 ? "bg-matcha-400" : "bg-matcha-600")}
                    />
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
        <div className="mt-3 flex items-center justify-end gap-1.5 text-caption text-sumi-600">
          <span>{language === "en" ? "Less" : "Бага"}</span>
          <span className="h-3 w-3 rounded-[3px] bg-sumi-900/10" />
          <span className="h-3 w-3 rounded-[3px] bg-matcha-200" />
          <span className="h-3 w-3 rounded-[3px] bg-matcha-400" />
          <span className="h-3 w-3 rounded-[3px] bg-matcha-600" />
          <span>{language === "en" ? "More" : "Их"}</span>
        </div>
        <p className="mt-3 text-caption text-sumi-600">
          {t.recentWeeks(days.length)}
        </p>
      </Card>
    </div>
  );
}
