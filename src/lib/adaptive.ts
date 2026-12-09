/**
 * АДАПТИВ ӨДРИЙН ЗОРИЛГО — бодит сул талаас санал.
 * ------------------------------------------------------------------
 * `readiness`-ийн хамгийн сул тулгуур + Алдааны дэвтрийн идэвхтэй алдааг
 * нэгтгэж, хэрэглэгчийн сонгосон 15/30/60 мин preset-ийн ХҮРЭЭНД багтах
 * фокус санал гаргана. Энэ функц нь квот/төлөвлөгөөг өөрчлөхгүй — зөвхөн
 * санал (badge) бөгөөд бодит цаг нь preset-ээс хэтрэхгүй.
 */
import type { Doc } from "./doc";
import type { Level } from "./types";
import { readiness, type PillarId } from "./readiness";
import { activeMistakes } from "./mistakes";

export interface AdaptiveFocus {
  pillar: PillarId;
  /** Тулгуурын бэлэн байдал 0–100. */
  pct: number;
  /** Энэ фокусанд санал болгож буй алдааны давтлагын тоо (0 = зөвхөн дасгал). */
  drillCount: number;
  /** Саналын бодит минут — `paceMinutes`-ээс хэзээ ч ихгүй. */
  minutes: number;
  /** Очих route. */
  to: string;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Хамгийн сул тулгуурыг сонгоно. 75%+ бол «тодорхой сул тал» гэж үзэхгүй.
 * Өгөгдөлгүй бол null — хуурамч зөвлөмж гаргахгүй.
 */
export function adaptiveFocus(
  doc: Pick<Doc, "exams" | "quizzes" | "mistakes">,
  level: Level,
  paceMinutes: number,
): AdaptiveFocus | null {
  const r = readiness(doc, level);
  const weakest = r.pillars
    .filter((p) => p.hasData)
    .slice()
    .sort((a, b) => a.score - b.score)[0];
  if (!weakest || weakest.score >= 75 || !Number.isFinite(paceMinutes) || paceMinutes <= 0) return null;

  const active = activeMistakes(doc.mistakes);
  const target = active.filter((m) => {
    const section = m.section ?? "vocab";
    if (weakest.id === "reading") return section === "reading";
    if (weakest.id === "listening") return section === "listening";
    return section === "vocab" || section === "kanji" || section === "grammar";
  });

  const drillCount = Math.min(target.length, clamp(Math.ceil((100 - weakest.score) / 12) + 1, 3, 10));
  /* 1 алдаа ≈ 0.6 мин; нийт нь preset-ийн 1/3-аас хэтрэхгүй (15 мин → 5 мин). */
  const cap = Math.max(3, Math.floor(paceMinutes / 3));
  const minutes = clamp(Math.ceil(Math.max(drillCount, 3) * 0.6), 3, cap);

  const to = weakest.id === "reading"
    ? (drillCount > 0 ? "mistakes?section=reading" : `reading?level=${level}`)
    : weakest.id === "listening"
      ? (drillCount > 0 ? "mistakes?section=listening" : `listening?level=${level}`)
      : (drillCount > 0 ? "mistakes?section=grammar" : `quiz?level=${level}`);

  return { pillar: weakest.id, pct: weakest.score, drillCount, minutes, to };
}
