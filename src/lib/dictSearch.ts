import type { Grammar, Level, SearchIndex } from "./types";
import { romajiToKana, toHiragana, toRomaji } from "./text";

export type Dir = "jp-mn" | "mn-jp" | "romaji";
export type Kind = "all" | "v" | "k" | "g";

export interface VocabHit { w: string; r: string; mn: string; lvl: Level; id: string; s: number; }
export interface KanjiHit { w: string; r: string; mn: string; lvl: Level; id: string; s: number; }
export interface GrammarHit { w: string; r: string; mn: string; en: string; hasMn: boolean; lvl: Level; id: string; s: number; }

export interface DictResults {
  vocab: VocabHit[];
  kanji: KanjiHit[];
  grammar: GrammarHit[];
}

const EMPTY: DictResults = { vocab: [], kanji: [], grammar: [] };

/** Хайлтын чиглэлээр талбарын жин. */
function weights(dir: Dir) {
  if (dir === "mn-jp") return { jp: 0.55, mn: 1, en: 0.4, romaji: 0.5 };
  if (dir === "romaji") return { jp: 0.6, mn: 0.5, en: 0.4, romaji: 1 };
  return { jp: 1, mn: 0.6, en: 0.35, romaji: 0.85 };
}

/** Нэг талбарын 0–100 оноо (яг/эхлэл/дэд тэмдэгт/уншилга/утга). */
function fieldScore(text: string, mn: string, en: string, romaji: string, needles: Set<string>, dir: Dir): number {
  let best = 0;
  for (const n of needles) {
    if (!n) continue;
    if (text === n) best = Math.max(best, 100);
    else if (text.startsWith(n)) best = Math.max(best, 75);
    else if (text.includes(n)) best = Math.max(best, 50);
    else if (mn && mn.includes(n)) best = Math.max(best, dir === "mn-jp" ? 62 : 38);
    else if (romaji && romaji.toLowerCase().includes(n.toLowerCase())) best = Math.max(best, dir === "romaji" ? 58 : 42);
    else if (en && en.toLowerCase().includes(n.toLowerCase())) best = Math.max(best, 22);
  }
  return best;
}

export function searchDictionary(
  index: SearchIndex | null,
  grammar: Grammar[],
  rawQ: string,
  dir: Dir = "jp-mn",
): DictResults {
  if (!index) return EMPTY;
  const q = rawQ.trim();
  if (!q) return EMPTY;
  const lower = q.toLowerCase();
  const needles = new Set<string>([
    q, lower, romajiToKana(lower), toHiragana(q), toHiragana(romajiToKana(lower)),
  ].filter(Boolean));

  const wts = weights(dir);

  const vocab: VocabHit[] = [];
  for (const [word, reading, mn, lvl, tier, id] of index.v) {
    const r = reading;
    const base = Math.max(
      fieldScore(word, mn, word, toRomaji(r), needles, dir) * wts.jp,
      fieldScore(r, mn, word, toRomaji(r), needles, dir) * wts.jp * 0.92,
      fieldScore(toRomaji(r), mn, word, toRomaji(r), needles, dir) * wts.romaji,
      fieldScore(mn, mn, word, toRomaji(r), needles, dir) * wts.mn,
    );
    if (base <= 0) continue;
    const score = base + (tier === 0 ? 4 : 0);
    vocab.push({ w: word, r, mn, lvl, id, s: score });
  }

  const kanji: KanjiHit[] = [];
  for (const [ch, on, mn, lvl] of index.k) {
    const base = Math.max(
      fieldScore(ch, mn, ch, on, needles, dir) * wts.jp,
      fieldScore(mn, mn, ch, on, needles, dir) * wts.mn,
      fieldScore(on, mn, ch, on, needles, dir) * wts.jp * 0.85,
    );
    if (base <= 0) continue;
    kanji.push({ w: ch, r: on, mn, lvl, id: ch, s: base });
  }

  const gHits: GrammarHit[] = [];
  for (const gr of grammar) {
    const en = Array.isArray(gr.en) ? gr.en.join("; ") : String(gr.en ?? "");
    const mn = gr.mn ?? en;
    const pattern = gr.p.replace(/[〜~]/g, "");
    const base = Math.max(
      fieldScore(pattern, mn, gr.p, pattern, needles, dir) * wts.jp,
      fieldScore(mn, mn, gr.p, pattern, needles, dir) * wts.mn,
    );
    if (base <= 0) continue;
    gHits.push({ w: gr.p, r: gr.lvl, mn: gr.mn ?? "", en, hasMn: !!gr.mn, lvl: gr.lvl, id: gr.id, s: base });
  }

  const sort = <T extends { s: number }>(a: T, b: T) => b.s - a.s;
  return {
    vocab: vocab.sort(sort).slice(0, 60),
    kanji: kanji.sort(sort).slice(0, 40),
    grammar: gHits.sort(sort).slice(0, 30),
  };
}
