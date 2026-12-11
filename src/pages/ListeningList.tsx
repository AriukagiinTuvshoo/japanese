import { useEffect, useMemo, useState } from "react";
import { href, useQuery } from "../lib/router";
import { useStore } from "../lib/store";
import { ui } from "../lib/i18n";
import { loadListeningLibrary } from "../lib/data";
import { LEVELS, type Level } from "../lib/types";
import {
  effectiveStatus, visibleLessons, type LessonStatus, type ListeningLibrary,
} from "../lib/ttsLesson";
import { Button, Card, Chip, Empty, Input, LevelBadge, PageHeader, Spinner } from "../components/ui";
import { cn } from "../utils/cn";

const STATUS_LABEL: Record<LessonStatus, string> = {
  verified: "✓ Хүнээр баталгаажсан",
  ready: "Үг батлагдсан · gate хүлээж байна",
  demo: "Загвар · хяналт хүлээж байна",
};

export function GateBadge({ status }: { status: LessonStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold",
        status === "verified" ? "border-matcha-200 bg-matcha-50 text-matcha-700"
          : status === "ready" ? "border-kin-200 bg-kin-50 text-kin-700"
            : "border-sumi-900/10 bg-sumi-900/[0.04] text-sumi-600",
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export default function ListeningList() {
  const { query, set } = useQuery();
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  /* Профайлын түвшинг дагана — бусад жагсаалттай ижил.
     Өмнө нь `#/listening` үргэлж N5 болж, толгойн сонгогч N3 байхад
     N5 хичээл харагддаг байв. */
  const level = (query.level as Level)
    || (doc.profile.current === "zero" ? doc.profile.target : doc.profile.current);
  const [q, setQ] = useState("");
  const [lib, setLib] = useState<ListeningLibrary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadListeningLibrary().then(setLib).catch(() => setFailed(true));
  }, []);

  const list = useMemo(
    () => (lib ? visibleLessons(lib, { level: query.all === "1" ? "all" : (level as never), q }) : []),
    [lib, level, q, query.all],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        jp="聴解"
        title={t.listeningLib}
        sub={lib
          ? `TTS хичээл · ${lib.counts.lessons} хичээл · ${lib.counts.verified} хүнээр баталгаажсан · ${doc.listeningDone.length} дуусгасан`
          : "TTS сонсголын хичээлүүд ачаалж байна…"}
        actions={(
          <Button variant={query.all === "1" ? "primary" : "outline"} onClick={() => set({ all: query.all === "1" ? "" : "1" })}>
            {t.allLevelsShow}
          </Button>
        )}
      />

      <Card className="p-4">
        <Input value={q} onChange={setQ} placeholder="Гарчиг, сэдэв…" icon="🔎" className="max-w-md" />
        {/* Түвшин бүрийн хичээлийн тоо — хоосон түвшинг урьдчилж харуулна. */}
        {lib && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t.allLevelsBtn}>
            {LEVELS.map((l) => {
              const n = lib.lessons.filter((x) => x.level === l).length;
              const on = query.all !== "1" && level === l;
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => set({ level: l, all: "" })}
                  aria-pressed={on}
                  className={cn(
                    "min-h-11 rounded-lg px-3 text-caption font-bold tabnum transition",
                    on ? "bg-sumi-900 text-washi-50"
                      : n === 0 ? "bg-sumi-900/5 text-sumi-500"
                        : "bg-sumi-900/5 text-sumi-600 hover:text-sumi-900",
                  )}
                >
                  {l} · {n}
                </button>
              );
            })}
          </div>
        )}
        {lib && (
          <div className="mt-3 space-y-2 rounded-xl bg-matcha-50/60 px-3.5 py-2.5">
            <Chip tone={lib.gate.readyForTts ? "matcha" : "kin"}>
              READY_FOR_TTS: {lib.gate.readyForTts ? "YES" : "NO"}
            </Chip>
            <p className="text-caption leading-relaxed text-sumi-600 [overflow-wrap:anywhere]">
              Golden Set-ийн <strong>{lib.gate.approved}/{lib.gate.total}</strong> үг хүнээр батлагдсан.
              Баталгаажаагүй хичээл «Загвар» гэж тэмдэглэгдэх ба <strong>хүнээр батлагдсан гэж хэзээ ч
              тэмдэглэгдэхгүй</strong>. Аудио нь статик файл байхгүй үед хөтчийн ja-JP дуу хоолойгоор тоглогдоно.
            </p>
          </div>
        )}
      </Card>

      {failed && <Empty icon="聴" title="Хичээл ачаалсангүй" sub="npm run listening:build ажиллуулж дахин оролдоно уу." />}
      {!lib && !failed && <Spinner />}
      {lib && list.length === 0 && (
        <Empty icon="聴" title={t.lessonNotFound} sub="Энэ түвшинд TTS хичээл байхгүй. «Бүх түвшин» сонгоно уу." />
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((l) => {
          const status = effectiveStatus(l, lib!.gate);
          const isDone = doc.listeningDone.includes(l.id);
          return (
            <a
              key={l.id}
              /* Түвшинг query-д хамт өгнө — detail дээр толгойн сонгогч
                 тухайн хичээлийн түвшинг идэвхтэй харуулна. */
              href={href(`listening?level=${l.level}`, l.id)}
              className="card group flex min-w-0 flex-col overflow-hidden p-0 transition hover:-translate-y-1 hover:border-shu-300"
            >
              <div className="relative grid aspect-[16/7] place-items-center overflow-hidden bg-sumi-900">
                <span className="font-jp text-[2.2rem] font-bold tracking-[0.3em] text-washi-50/90">聴</span>
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-shu-500/95 text-reading text-white">▶</span>
                </span>
                <span className="absolute bottom-2 right-2 rounded-md bg-sumi-950/80 px-1.5 py-0.5 font-mono text-caption font-bold text-white">
                  ~{Math.max(1, Math.ceil(l.durationSec / 60))} {t.minutes}
                </span>
                {isDone && <span className="absolute left-2 top-2 rounded-md bg-matcha-500 px-1.5 py-0.5 text-caption font-bold text-white">✓</span>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 font-jp text-body font-bold leading-snug text-sumi-900">{l.titleJp}</h3>
                  <LevelBadge level={l.level} size="sm" />
                </div>
                <p className="mt-1 text-small font-semibold text-sumi-600">{l.titleMn}</p>
                <div className="mt-2"><GateBadge status={status} /></div>
                <div className="mt-auto flex flex-wrap gap-1.5 border-t border-sumi-900/8 pt-3">
                  <Chip tone="sumi">{l.topic}</Chip>
                  <Chip tone="ai">語 {l.vocab.length}</Chip>
                  <Chip tone="kin">問 {l.questions.length}</Chip>
                  <Chip tone="sumi">TTS</Chip>
                </div>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
