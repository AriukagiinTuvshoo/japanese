import { useEffect, useState } from "react";
import { loadCoverage, type CoverageSnapshot } from "../lib/data";
import { Card, SectionTitle, Spinner } from "./ui";
import type { Level } from "../lib/types";

const LEVELS: Level[] = ["N5", "N4", "N3", "N2", "N1"];
const KINDS: { id: string; label: string }[] = [
  { id: "vocab", label: "Үг" },
  { id: "kanji", label: "Ханз" },
  { id: "grammar", label: "Дүрэм" },
  { id: "reading", label: "Уншлага" },
  { id: "listening", label: "Сонсгол" },
];

const tone = (pct: number) =>
  pct >= 90 ? "text-matcha-600" : pct >= 50 ? "text-kin-700" : "text-shu-600";

/**
 * Агуулгын бүрхүүл — `npm run data:coverage:write`-ийн үүсгэсэн snapshot-ыг
 * уншина. Зөвхөн дотоод хэрэглээ: контентын ажлыг чиглүүлэх зорилготой.
 */
export function CoveragePanel() {
  const [data, setData] = useState<CoverageSnapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadCoverage()
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  if (failed) {
    return (
      <Card>
        <SectionTitle title="Агуулгын бүрхүүл" />
        <p className="mt-2 text-body-sm text-sumi-600">
          Snapshot олдсонгүй. <code className="font-mono text-caption">npm run data:coverage:write</code> ажиллуулна уу.
        </p>
      </Card>
    );
  }
  if (!data) return <Spinner />;

  return (
    <Card>
      <SectionTitle
        title="Агуулгын бүрхүүл"
        sub="Түвшин × төрөл · бодит тоо / JLPT-ийн ойролцоо жишиг"
      />
      <div className="-mx-1 mt-3 overflow-x-auto px-1">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <thead>
            <tr className="text-caption font-bold text-sumi-500">
              <th className="pb-2 pr-3 font-bold">Түвшин</th>
              {KINDS.map((k) => (
                <th key={k.id} className="pb-2 pr-3 text-right font-bold">{k.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LEVELS.map((lv) => (
              <tr key={lv} className="border-t border-sumi-900/8">
                <th scope="row" className="py-2 pr-3 text-small font-bold">{lv}</th>
                {KINDS.map((k) => {
                  const n = data.counts[lv]?.[k.id] ?? 0;
                  const total = data.target[lv]?.[KINDS.findIndex((x) => x.id === k.id)] ?? 0;
                  const pct = data.coverage[lv]?.[k.id] ?? 0;
                  return (
                    <td key={k.id} className="py-2 pr-3 text-right">
                      <span className="font-mono text-caption tabnum text-sumi-700">{n.toLocaleString()}</span>
                      <span className="font-mono text-caption tabnum text-sumi-400">/{total.toLocaleString()}</span>
                      <span className={`ml-1.5 font-mono text-caption font-bold tabnum ${tone(pct)}`}>{pct}%</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-caption leading-relaxed text-sumi-500">
        Цоорхой (50%-иас доош): {data.gaps.length} · {data.gaps.slice(0, 8).map((g) => `${g.level} ${KINDS.find((k) => k.id === g.kind)?.label ?? g.kind} ${g.pct}%`).join(" · ")}
      </p>
      <p className="mt-1 text-caption text-sumi-400">
        Жишиг нь ойролцоо; 100% нь «хангалттай» гэсэн үг биш. Тоо нь зөвхөн чиглэл харуулна.
      </p>
    </Card>
  );
}
