/**
 * АЛДААНЫ ДЭВТЭР — цэвэр логик.
 * ------------------------------------------------------------------
 * `Mistake` нь аль хэсэг, ямар эх сурвалж, ямар шалтгаантай болохыг хадгална.
 * Re-test-д зориулж асуултын snapshot (`options`, `answerIndex`) хамт бичнэ —
 * ингэснээр SRS/контент дахин ачаалахгүйгээр алдсан асуултаа дахин шалгана.
 *
 * Гарах дүрэм: `passes` (монотон) 2 хүрэхэд идэвхтэй дараалалаас гарна.
 * Нэг буруу re-test нь `passes`-ыг 0 болгож буцаана (дахин эхнээс).
 */
import type { Mistake, MistakeReason, MistakeSection, MistakeSource } from "./doc";
import type { Level } from "./types";
import type { Question } from "./study";

/** Идэвхтэй дараалалаас гарахад шаардлагатай зөв re-test. */
export const PASS_TARGET = 2;

export function mistakePasses(m: Pick<Mistake, "passes" | "resolved">): number {
  const raw = Math.max(m.passes ?? 0, m.resolved ?? 0);
  return Math.min(PASS_TARGET, Math.max(0, Math.round(raw)));
}

export function isMistakeActive(m: Pick<Mistake, "passes" | "resolved">): boolean {
  return mistakePasses(m) < PASS_TARGET;
}

/** `kind` (vocab-jp-mn, kanji-read, grammar-use, reading, vocab-listen…) → хэсэг. */
export function sectionOfKind(kind: string): MistakeSection {
  /* N2 багц: `n2-reading-m13` / `n2-lang-m5`. */
  if (kind.startsWith("n2-reading")) return "reading";
  if (kind === "reading") return "reading";
  if (kind === "vocab-listen" || kind === "listening") return "listening";
  if (kind.startsWith("grammar")) return "grammar";
  if (kind.startsWith("kanji")) return "kanji";
  return "vocab";
}

/** SRS-д хийх түлхүүр — reading/listening-ийн асуулт нь карт болохгүй. */
export function srsKeyOfMistake(m: Pick<Mistake, "id" | "section" | "kind">): string | null {
  /* Багц асуултын id нь SRS карт биш — толь/ханзны бичлэг рүү заадаггүй. */
  if (m.kind.startsWith("n2-")) return null;
  const section = m.section ?? sectionOfKind(m.kind);
  if (section === "vocab") return m.id;
  if (section === "kanji") return m.id;
  if (section === "grammar") return `g:${m.id.replace(/^g:/, "")}`;
  return null;
}

/** 1 товчлолын шалтгаанууд — UI товчнуудын дараалал. */
export const MISTAKE_REASONS: MistakeReason[] = ["vocab", "grammar", "kanji", "time", "listening"];

/** Дахин шалгах асуулт — snapshot бүрэн бол л үүснэ. */
export function retestQuestion(m: Mistake): Question | null {
  const options = (m.options ?? []).filter((x) => typeof x === "string" && x.length > 0).slice(0, 4);
  const answer = typeof m.answerIndex === "number" ? m.answerIndex : -1;
  if (options.length < 2 || answer < 0 || answer >= options.length) return null;
  const section = m.section ?? sectionOfKind(m.kind);
  return {
    id: m.id,
    kind: m.kind,
    level: m.level,
    prompt: m.prompt,
    promptSub: m.note,
    options,
    answer,
    explain: m.explain ?? m.note,
    section,
    refId: m.id,
  };
}

export interface MistakeFilter {
  section?: MistakeSection | "all";
  reason?: MistakeReason | "all";
  level?: string;
}

/** Идэвхтэй алдаанууд — хамгийн сүүлд алдсан нь эхэндээ. */
export function activeMistakes(mistakes: Mistake[], filter: MistakeFilter = {}): Mistake[] {
  return mistakes
    .filter((m) => isMistakeActive(m))
    .filter((m) => !filter.section || filter.section === "all" || (m.section ?? sectionOfKind(m.kind)) === filter.section)
    .filter((m) => !filter.reason || filter.reason === "all" || m.reason === filter.reason)
    .filter((m) => !filter.level || filter.level === "all" || m.level === filter.level)
    .sort((a, b) => b.at - a.at);
}

/** Re-test-ийн асуултууд; snapshotгүй хуучин бичлэгүүд алгасагдана. */
export function buildRetestQuestions(mistakes: Mistake[]): Question[] {
  return activeMistakes(mistakes)
    .map(retestQuestion)
    .filter((q): q is Question => !!q);
}

export interface SrsPushEntry {
  key: string;
  level: Level;
  section: MistakeSection;
}

export interface SrsPushResult {
  added: SrsPushEntry[];
  skipped: number;
}

/**
 * Алдаануудыг SRS руу оруулах түлхүүрүүд — давхардалгүй.
 * `existing` нь одоо байгаа SRS түлхүүрүүд; байгаа бол алгасна.
 */
export function srsKeysToAdd(
  mistakes: Mistake[],
  existing: Record<string, unknown>,
): SrsPushResult {
  const seen = new Set<string>();
  const added: SrsPushEntry[] = [];
  let skipped = 0;
  for (const m of activeMistakes(mistakes)) {
    const key = srsKeyOfMistake(m);
    if (!key) { skipped += 1; continue; }
    if (existing[key] || seen.has(key)) { skipped += 1; continue; }
    seen.add(key);
    added.push({ key, level: m.level, section: m.section ?? sectionOfKind(m.kind) });
  }
  return { added, skipped };
}

/** Алдааны эх сурвалжийн шошгоны түлхүүр. */
export const SOURCE_LABEL: Record<MistakeSource, string> = {
  quiz: "quiz",
  exam: "exam",
  sprint: "sprint",
  reading: "reading",
  listening: "listening",
  srs: "srs",
};
