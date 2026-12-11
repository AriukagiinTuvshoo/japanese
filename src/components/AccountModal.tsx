import { useEffect, useRef, useState } from "react";
import { cn } from "../utils/cn";
import { useStore } from "../lib/store";
import { Button, Chip, Modal, Select, Tabs } from "./ui";
import { LEVELS, type Level } from "../lib/types";
import { LEVEL_LABEL } from "../lib/text";
import { ui } from "../lib/i18n";
import { mistakeCounts } from "../lib/deletions";
import { dueCards } from "../lib/srs";
import { backupFilename, downloadJson } from "../lib/download";
import { inspectImport, type ImportMode, type ImportSummary } from "../lib/importProgress";

type Tab = "profile" | "settings" | "backup";

export function AccountModal({ onClose }: { onClose: () => void }) {
  const { doc, streak, levelInfo } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [tab, setTab] = useState<Tab>("profile");
  return (
    <Modal onClose={onClose} title={t.accountTitle} wide>
      <div className="border-b border-sumi-900/10 px-6 py-3">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "profile", label: t.profileTab, icon: "人" },
            { id: "settings", label: t.studySettingsTab, icon: "設" },
            { id: "backup", label: t.backupTab, icon: "雲" },
          ]}
        />
      </div>
      <div className="px-6 py-6">
        {tab === "profile" && <Profile onOpenBackup={() => setTab("backup")} />}
        {tab === "settings" && <Settings />}
        {tab === "backup" && <BackupPanel />}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-sumi-900/10 bg-white/50 px-6 py-3 text-caption text-sumi-600">
        <span className="tabnum">{t.level} {levelInfo.level}</span>
        <span>·</span>
        <span className="tabnum">{doc.xp.toLocaleString()} {t.pointsUnit2}</span>
        <span>·</span>
        <span>{streak} {t.days}</span>
        <span className="ml-auto flex items-center gap-2">
          <Chip tone="sumi">{t.localOnlyChip}</Chip>
        </span>
      </div>
    </Modal>
  );
}

export function Profile({ onOpenBackup }: { onOpenBackup?: () => void }) {
  const { doc, actions, streak, levelInfo, today } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const p = doc.profile;
  const [name, setName] = useState(p.name);
  const [saved, setSaved] = useState(false);
  const mistakeTally = mistakeCounts(doc.mistakes);
  const due = dueCards(doc.srs).length;
  const displayName = p.name.trim() || t.defaultProfileName;
  const canSaveName = name.trim().length > 0 && name.trim() !== p.name.trim();

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(timer);
  }, [saved]);

  const saveName = () => {
    if (!canSaveName) return;
    actions.patchProfile({ name: name.trim() });
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 rounded-2xl border border-sumi-900/10 bg-white/60 p-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sumi-900 font-mincho text-lead font-bold text-washi-50">
          {displayName[0]?.toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-body font-extrabold">{displayName}</p>
          <p className="truncate text-small text-sumi-600">
            {t.level} {levelInfo.level} · {doc.xp.toLocaleString()} {t.pointsUnit2}
          </p>
          <p className="mt-0.5 text-caption text-sumi-600">
            {streak} {t.days} · {t.dailyGoalRow}: {p.dailyGoal} {t.minutes}
          </p>
        </div>
        <Chip tone="sumi" className="ml-auto">{t.localOnlyChip}</Chip>
      </div>

      <label className="block">
        <span className="text-small font-bold text-sumi-700">{t.displayName}</span>
        <div className="mt-1.5 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveName()}
            placeholder={t.namePlaceholder}
            className="h-11 min-w-0 flex-1 rounded-xl border border-sumi-900/15 bg-white px-4 text-body-sm font-semibold outline-none focus:border-shu-500"
          />
          <Button onClick={saveName} disabled={!canSaveName}>{t.save}</Button>
        </div>
        <p className={cn("mt-1.5 text-caption", saved ? "font-bold text-matcha-700" : "text-sumi-600")}>
          {saved ? t.profileNameSaved : t.profileNameHint}
        </p>
      </label>

      <div>
        <p className="mb-2 text-small font-bold text-sumi-700">{t.language}</p>
        <div className="flex items-center rounded-xl border border-sumi-900/10 bg-white/70 p-1">
          {(["mn", "en"] as const).map((lang) => (
            <button key={lang} onClick={() => actions.patchProfile({ language: lang })}
              aria-pressed={language === lang}
              className={cn("h-9 flex-1 rounded-lg font-mono text-caption font-extrabold transition",
                language === lang ? "bg-shu-500 text-white" : "text-sumi-600 hover:text-sumi-900")}>
              {lang === "mn" ? "Монгол" : "English"}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-small font-bold text-sumi-700">{t.progressOverview}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { l: t.targetLevelLabel, v: p.target },
            { l: t.selectedLevelRow, v: p.current === "zero" ? t.beginner : p.current },
            { l: t.today, v: `${today.min}/${p.dailyGoal} ${t.minutes}` },
            { l: t.srsCardsRow, v: Object.keys(doc.srs).length.toLocaleString() },
            { l: t.reviewsRow, v: Object.values(doc.srs).reduce((a, c) => a + c.n, 0).toLocaleString() },
            { l: t.srsDueRow, v: due.toLocaleString() },
            { l: t.mistakesRow, v: mistakeTally.records.toLocaleString() },
          ].map((x) => (
            <div key={x.l} className="card-flat px-4 py-3">
              <p className="text-caption font-bold uppercase tracking-wide text-sumi-600">{x.l}</p>
              <p className="mt-1 font-mono text-reading font-extrabold">{x.v}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-kin-100 bg-kin-50/60 p-4 text-small leading-relaxed text-kin-700">
        <p>{t.localOnlyBody}</p>
        {onOpenBackup && (
          <button
            type="button"
            onClick={onOpenBackup}
            className="mt-2 min-h-11 rounded-lg border border-kin-300 bg-white/70 px-3 py-1.5 text-caption font-bold text-kin-800 transition hover:bg-white"
          >
            {t.backupTab} →
          </button>
        )}
      </div>
    </div>
  );
}

export function Settings() {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const p = doc.profile;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-small font-bold text-sumi-700">{t.targetLevelLabel}</span>
          <Select value={p.target} onChange={(v) => actions.patchProfile({ target: v as Level })}
            options={LEVELS.map((l) => ({ id: l, label: `${l} — ${LEVEL_LABEL[language][l]}` }))} />
        </label>
        <label className="block">
          <span className="text-small font-bold text-sumi-700">{t.currentLevelRow}</span>
          <Select value={p.current} onChange={(v) => actions.patchProfile({ current: v as Level | "zero" })}
            options={[
              { id: "zero", label: t.beginner },
              ...LEVELS.map((l) => ({ id: l, label: `${l} — ${LEVEL_LABEL[language][l]}` })),
            ]} />
        </label>
        <label className="block">
          <span className="text-small font-bold text-sumi-700">{t.dailyGoalInput}</span>
          <input type="number" min={5} max={300} value={p.dailyGoal}
            onChange={(e) => actions.patchProfile({ dailyGoal: Math.max(5, Number(e.target.value) || 30) })}
            className="mt-1.5 h-11 w-full rounded-xl border border-sumi-900/15 bg-white px-4 text-body-sm font-semibold outline-none focus:border-shu-500" />
        </label>
        <label className="block">
          <span className="text-small font-bold text-sumi-700">{t.newCardsInput}</span>
          <input type="number" min={0} max={80} value={p.newPerDay}
            onChange={(e) => actions.patchProfile({ newPerDay: Math.max(0, Number(e.target.value) || 0) })}
            className="mt-1.5 h-11 w-full rounded-xl border border-sumi-900/15 bg-white px-4 text-body-sm font-semibold outline-none focus:border-shu-500" />
        </label>
      </div>

      <div className="space-y-2.5">
        <Toggle label={t.furiganaToggle} sub={t.furiganaSub} on={p.furigana} onChange={(v) => actions.patchProfile({ furigana: v })} />
        <Toggle label={t.romajiToggle} sub={t.romajiSub} on={p.romaji} onChange={(v) => actions.patchProfile({ romaji: v })} />
      </div>

      <label className="block">
        <span className="flex justify-between text-small font-bold text-sumi-700">
          {t.speechRate} <span className="font-mono tabnum">{p.rate.toFixed(2)}×</span>
        </span>
        <input type="range" min={0.5} max={1.3} step={0.05} value={p.rate}
          onChange={(e) => actions.patchProfile({ rate: Number(e.target.value) })} className="mt-2 w-full" />
      </label>

      <div className="rounded-2xl border border-sumi-900/10 bg-white/60 p-4">
        <p className="text-body-sm font-bold">{t.examDateTitle}</p>
        <p className="mt-1 text-caption text-sumi-600">{t.examDateSub}</p>
        <input type="date" value={p.examDate} onChange={(e) => actions.patchProfile({ examDate: e.target.value })}
          className="mt-2.5 h-10 rounded-xl border border-sumi-900/15 bg-white px-3 text-small font-semibold outline-none focus:border-shu-500" />
      </div>
    </div>
  );
}

function Toggle({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-sumi-900/10 bg-white/60 px-4 py-3">
      <div>
        <p className="text-body-sm font-bold">{label}</p>
        {sub && <p className="text-caption text-sumi-600">{sub}</p>}
      </div>
      <button
        onClick={() => onChange(!on)}
        aria-pressed={on}
        className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-shu-500" : "bg-sumi-900/20")}
      >
        <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-6" : "left-1")} />
      </button>
    </div>
  );
}

export function BackupPanel() {
  const { doc, actions } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [pending, setPending] = useState<{ text: string; summary: ImportSummary } | null>(null);
  const mistakeTally = mistakeCounts(doc.mistakes);
  const en = language === "en";
  const copy = en ? {
    importTitle: "Review before restoring",
    importBody: "The file passed schema validation. Merge keeps both sides' SRS history; Replace overwrites this device.",
    merge: "Merge",
    replace: "Replace all",
    cancel: "Cancel",
    replaceConfirm: "Replace ALL local progress with this file? A backup of the current data is saved first.",
    merged: "Progress merged.",
    replaced: "Progress restored (replaced).",
  } : {
    importTitle: "Сэргээхийн өмнө шалгана уу",
    importBody: "Файл schema шалгалтад тэнцлээ. «Нэгтгэх» нь хоёр талын SRS-ийг хадгална; «Орлуулах» нь энэ төхөөрөмжийн ахицыг бүрэн солино.",
    merge: "Нэгтгэх",
    replace: "Бүгдийг орлуулах",
    cancel: "Цуцлах",
    replaceConfirm: "Энэ төхөөрөмжийн БҮХ ахицыг файлаар солих уу? Одоогийн баримт эхлээд нөөцлөгдөнө.",
    merged: "Ахиц нэгтгэгдлээ.",
    replaced: "Ахиц сэргээгдлээ (орлуулсан).",
  };

  useEffect(() => { if (!msg) return; const timer = setTimeout(() => setMsg(""), 5000); return () => clearTimeout(timer); }, [msg]);

  const exportData = () => {
    downloadJson(backupFilename(), actions.exportJSON());
    setMsg(t.backupSaved);
  };

  const runImport = (mode: ImportMode) => {
    if (!pending) return;
    if (mode === "replace" && !window.confirm(copy.replaceConfirm)) return;
    const res = actions.importProgress(pending.text, mode);
    if (!res.ok) { setErr(res.message); return; }
    setErr("");
    setPending(null);
    setMsg(`${mode === "merge" ? copy.merged : copy.replaced} · ${res.summary.srsCards} ${t.srsCardsRow}`);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-kin-100 bg-kin-50/60 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-body-sm font-extrabold text-kin-700">{t.localOnlyTitle}</p>
          <Chip tone="sumi">{t.localOnlyChip}</Chip>
        </div>
        <p className="mt-1 text-small leading-relaxed text-kin-600">{t.localOnlyBody}</p>
      </div>

      <div className="rounded-2xl border border-sumi-900/10 bg-white/60 p-4">
        <p className="text-body-sm font-bold">{t.fileBackup}</p>
        <p className="mt-1 text-caption text-sumi-600">{t.fileBackupBody}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="dark" onClick={exportData}>{t.downloadBtn}</Button>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>{t.restoreBtn}</Button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const res = inspectImport(await f.text());
              e.target.value = "";
              if (!res.ok) { setPending(null); setErr(res.message); return; }
              setErr("");
              setPending({ text: JSON.stringify(res.doc), summary: res.summary });
            }} />
          <Button size="sm" variant="danger" className="ml-auto"
            onClick={() => { if (window.confirm(t.resetConfirm)) { actions.reset(); setMsg(t.resetDone); } }}>
            {t.resetBtn}
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-caption text-sumi-600">
          <span className="tabnum">{t.srsCardsRow} {Object.keys(doc.srs).length.toLocaleString()}</span>
          <span className="tabnum">{t.reviewsRow} {Object.values(doc.srs).reduce((a, c) => a + c.n, 0).toLocaleString()}</span>
          <span className="tabnum">{t.mistakesRow} {t.mistakeCountsLabel(mistakeTally.records, mistakeTally.remaining)}</span>
        </div>
      </div>

      {pending && (
        <div className="rounded-2xl border border-ai-200 bg-ai-50/70 p-4">
          <p className="text-body-sm font-extrabold text-ai-700">{copy.importTitle}</p>
          <p className="mt-1 text-caption leading-relaxed text-sumi-600">{copy.importBody}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-caption tabnum text-sumi-700">
            <dt className="text-sumi-600">{t.srsCardsRow}</dt><dd className="font-bold">{pending.summary.srsCards.toLocaleString()}</dd>
            <dt className="text-sumi-600">XP</dt><dd className="font-bold">{pending.summary.xp.toLocaleString()}</dd>
            <dt className="text-sumi-600">{en ? "Profile" : "Профайл"}</dt><dd className="truncate font-bold">{pending.summary.name || "—"}</dd>
            <dt className="text-sumi-600">{en ? "Exported" : "Нөөцлөсөн"}</dt>
            <dd className="font-bold">{pending.summary.updatedAt ? new Date(pending.summary.updatedAt).toLocaleDateString() : "—"}</dd>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="dark" onClick={() => runImport("merge")}>{copy.merge}</Button>
            <Button size="sm" variant="danger" onClick={() => runImport("replace")}>{copy.replace}</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>{copy.cancel}</Button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="rounded-xl bg-shu-50 px-3.5 py-2.5 text-small font-bold text-shu-600">{err}</p>}
      {msg && <p className="rounded-xl bg-matcha-50 px-3.5 py-2.5 text-small font-bold text-matcha-600">{msg}</p>}
    </div>
  );
}
