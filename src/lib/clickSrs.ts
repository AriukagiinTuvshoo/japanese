/**
 * 1-ДЭРЭЭ СУРАХ — уншилт/сонсголын үгийг SRS-д нэмэх цэвэр туслах.
 *
 * `doc.srs` нь картын цорын ганц эх сурвалж. Ижил үгийг дахин дарахад
 * картыг ДАХИН хуваарилахгүй, шинээр үүсгэхгүй — зөвхөн `added: false`
 * буцаана. Ингэснээр давхар даралт хуваарийг эвдэхгүй.
 */
import type { Card } from "./srs";
import type { Level } from "./types";

export interface QueueResult {
  srs: Record<string, Card>;
  added: string[];
  skipped: string[];
}

export function hasSrsCard(srs: Record<string, Card>, id: string): boolean {
  return Object.prototype.hasOwnProperty.call(srs, id);
}

/**
 * `ids`-ийг SRS-д нэмнэ. Аль хэдийн байгаа id-г хөндөхгүй.
 * Цэвэр функц — `now`-ыг тестэд тогтмол болгож болно.
 */
export function queueSrsIds(
  srs: Record<string, Card>,
  ids: readonly string[],
  now = Date.now(),
): QueueResult {
  const next = { ...srs };
  const added: string[] = [];
  const skipped: string[] = [];
  for (const id of ids) {
    if (hasSrsCard(next, id)) { skipped.push(id); continue; }
    next[id] = {
      due: now + 10 * 60_000,
      st: 0,
      df: 5,
      n: 0,
      l: 0,
      last: 0,
      ph: "new",
      streak: 0,
      h: [],
    };
    added.push(id);
  }
  return { srs: next, added, skipped };
}

/** Сонсгол/уншилтын glossary мөрөөс SRS-д орох id. */
export function vocabSrsId(ref: { id?: string; w: string }): string {
  return ref.id?.trim() || ref.w.trim();
}

export function levelOf(ref: { lvl?: string }): Level {
  return (ref.lvl as Level) || "N5";
}
