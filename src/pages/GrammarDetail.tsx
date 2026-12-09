import { useEffect, useMemo, useState } from "react";
import { href, navigate } from "../lib/router";
import { useStore } from "../lib/store";
import { loadGrammar } from "../lib/data";
import type { Grammar, Level } from "../lib/types";
import { grammarLabel, LEVEL_LABEL, stripFurigana } from "../lib/text";
import { structureLabel } from "../lib/grammar-structure";
import { Button, Card, Chip, Empty, Furigana, LevelBadge, NuanceNote, SectionTitle, SpeakButton, Spinner, Tabs } from "../components/ui";
import { MN_PENDING, grammarEn, grammarMnMissing, ui } from "../lib/i18n";
import { GrammarContrastBlock } from "../components/GrammarContrast";

/** `level` (жишээ: `#/grammar/ni-saishite?level=N2`) байвал эхлээд тэр түвшинг хайна. */
export default function GrammarDetail({ id, level }: { id: string; level?: Level }) {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [items, setItems] = useState<Grammar[] | null>(null);
  const [tab, setTab] = useState<"detail" | "compare" | "examples">("detail");
  useEffect(() => {
    let cancelled = false;
    setItems(null);
    (async () => {
      const order: Level[] = ["N5", "N4", "N3", "N2", "N1"];
      const hinted = level ? [level, ...order.filter((l) => l !== level)] : order;
      for (const l of hinted) {
        const list = await loadGrammar(l);
        if (cancelled) return;
        if (list.some((g) => g.id === id)) { setItems(list); return; }
      }
      if (!cancelled) setItems([]);
    })();
    return () => { cancelled = true; };
  }, [id, level]);

  const g = items?.find((x) => x.id === id);
  const done = doc.grammarDone.includes(id);

  const similar = useMemo(() => {
    if (!g || !items) return [];
    const core = g.p.replace(/[〜~]/g, "");
    const head = core.slice(0, Math.max(1, Math.ceil(core.length / 2)));
    return items.filter((x) => x.id !== g.id && (x.p.includes(head) || x.p.replace(/[〜~]/g, "").includes(head))).slice(0, 6);
  }, [g, items]);

  if (!items) return <Spinner label={t.loadingGrammar} lang={language} />;
  if (!g) return <Empty icon="無" title={t.grammarNotFound} sub={id} action={<Button onClick={() => navigate("grammar")}>← {t.grammar}</Button>} />;

  const en = Array.isArray(g.en) ? g.en.join("; ") : String(g.en ?? "");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => navigate(`grammar?level=${g.lvl}`)}>← {t.grammar}</Button>
        <span className="text-caption text-sumi-400">{LEVEL_LABEL[language][g.lvl]} ({g.lvl})</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant={done ? "soft" : "outline"} onClick={() => actions.toggleGrammar(g.id, g.lvl)}>
            {done ? t.seenBtn : t.markSeen}
          </Button>
          <Button size="sm" onClick={() => navigate(`quiz?mode=grammar-mn&level=${g.lvl}`)}>{t.practiceBtn}</Button>
        </div>
      </div>

      <Card className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <LevelBadge level={g.lvl} />
          <Chip tone="murasaki">{t.grammarChip}</Chip>
          {g.jlpt !== g.lvl && <Chip tone="sumi">JLPT {g.jlpt}</Chip>}
        </div>
        <h1 className="mt-4 font-jp text-display font-extrabold leading-tight">{grammarLabel(g.p, language)}</h1>
        {g.mn ? (
          <p className="mt-4 text-subhead font-bold leading-relaxed text-sumi-900">{g.mn}</p>
        ) : (
          <p className="mt-4 text-reading font-semibold text-sumi-500">
            {language === "en" ? (en || MN_PENDING) : <span className="italic">{MN_PENDING}</span>}
          </p>
        )}
        {/* Нюансын тэмдэглэл нэг дор; өгөгдөлд байхгүй бол огт гарахгүй. */}
        <NuanceNote text={g.note} title={t.nuance} className="mt-4" />
        {!g.mn && en && (
          <p className="mt-3 text-small text-sumi-500">{t.enSource2} {en}</p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate(`quiz?mode=grammar-mn&level=${g.lvl}`)}>{t.meaningDrill}</Button>
          <a href={href("admin")} className="inline-flex h-8 items-center rounded-lg px-3 text-small font-bold text-sumi-500 hover:bg-sumi-900/6">{t.improveLink2}</a>
        </div>
      </Card>

      <Tabs value={tab} onChange={setTab} items={[
        { id: "detail", label: t.usageTab, icon: "用" },
        { id: "examples", label: t.examplesTab2, icon: "例", badge: g.ex.length || undefined },
        { id: "compare", label: t.compareTab, icon: "比", badge: similar.length || undefined },
      ]} />

      {tab === "detail" && (
        <div className="grid gap-5">
          <Card>
            <SectionTitle jp="形" title={t.structure} />
            {g.form ? (
              <p className="rounded-xl bg-sumi-900/[0.045] px-4 py-3 font-jp text-body-sm leading-relaxed">{structureLabel(g.form, language)}</p>
            ) : (
              <p className="text-small text-sumi-500">{t.structureMissing}</p>
            )}
            <div className="mt-4 space-y-2.5 text-small">
              <div className="flex justify-between border-b border-sumi-900/6 pb-2.5">
                <span className="font-bold text-sumi-500">{t.levelRow}</span>
                <span className="font-semibold">{g.lvl} — {LEVEL_LABEL[language][g.lvl]}</span>
              </div>
              <div className="flex justify-between border-b border-sumi-900/6 pb-2.5">
                <span className="font-bold text-sumi-500">{t.relatedGrammarRow}</span>
                <span className="font-semibold">{g.related.length || similar.length || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-sumi-500">{t.srcPool}</span>
                <span className="font-semibold">OpenJLPT (CC-BY-SA-4.0)</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === "examples" && (
        <Card>
          <SectionTitle jp="例文" title={t.examplesTitle} />
          {g.ex.length === 0 ? <Empty icon="例" title={t.noExamples} /> : (
            <ul className="space-y-3">
              {g.ex.map((e, i) => (
                <li key={i} className="rounded-xl border border-sumi-900/8 bg-white/60 p-4">
                  <div className="flex items-start gap-3">
                    <Furigana text={e.fg ?? e.ja ?? ""} show={doc.profile.furigana} className="flex-1 text-reading font-semibold leading-[1.95]" />
                    {e.ja && <SpeakButton text={stripFurigana(e.ja)} />}
                  </div>
                  {language === "mn" && e.mn && <p className="mt-2 text-body-sm font-semibold text-sumi-800">{t.mnColon} {e.mn}</p>}
                  {e.en && <p className="mt-1 text-small text-sumi-500">{language === "mn" ? <>{t.enLabel} {e.en}</> : e.en}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "compare" && (
        <Card>
          <GrammarContrastBlock grammarId={g.id} className="mb-4" />
          <SectionTitle jp="比較" title={t.compareTitle} sub={t.compareSub} />
          {similar.length === 0 ? <Empty icon="比" title={t.compareNotFound} /> : (
            <div className="grid gap-3 sm:grid-cols-2">
              {similar.map((s) => (
                <a key={s.id} href={href(`grammar?level=${s.lvl}`, s.id)} className="card-flat p-4 transition hover:-translate-y-0.5 hover:border-shu-300">
                  <div className="flex items-center gap-2">
                    <span className="font-jp text-body font-bold">{s.p}</span>
                    <LevelBadge level={s.lvl} size="sm" />
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-small leading-relaxed text-sumi-700">
                    {language === "en"
                      ? (grammarEn(s) || s.mn || MN_PENDING)
                      : (s.mn || <span className="italic text-sumi-400">{MN_PENDING}</span>)}
                  </p>
                  {language === "mn" && grammarMnMissing(s) && grammarEn(s) && (
                    <p className="mt-0.5 line-clamp-1 text-caption text-sumi-400">
                      {t.enLabel} {grammarEn(s)}
                    </p>
                  )}
                </a>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
