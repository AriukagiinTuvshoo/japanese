/** Kanji explorer-ийн URL/filter/sort туслах. */
import { EXPLORER_STATES, matchesExplorerState, type ExplorerState } from "./explorer";
import type { Kanji } from "./types";

export type KanjiView = "grid" | "cards";
export type KanjiSort = "freq" | "stroke" | "grade" | "level";

export const KANJI_SORTS: KanjiSort[] = ["freq", "stroke", "grade", "level"];

export interface KanjiExplorerState {
  q: string;
  rad: string;
  state: ExplorerState;
  sort: KanjiSort;
  view: KanjiView;
  sel?: string;
  page: number;
}

const isOneCharacter = (value: string | undefined) => !!value && [...value].length === 1;

/** URL query-г UI state болгоно; буруу утгуудыг аюулгүй default болгоно. */
export function parseKanjiExplorerQuery(query: Record<string, string | undefined>): KanjiExplorerState {
  const sort = KANJI_SORTS.includes(query.sort as KanjiSort) ? (query.sort as KanjiSort) : "freq";
  const state = EXPLORER_STATES.includes(query.state as ExplorerState)
    ? (query.state as ExplorerState)
    : "all";
  const pageNumber = Number(query.page);
  const page = Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  return {
    q: query.q ?? "",
    rad: query.rad && query.rad !== "all" ? query.rad : "all",
    state,
    sort,
    view: query.view === "cards" ? "cards" : "grid",
    sel: isOneCharacter(query.sel) ? query.sel : undefined,
    page,
  };
}

/** Хайлт + radical + SRS state/favorite шүүлт. */
export function filterKanji(
  items: Kanji[],
  filters: Pick<KanjiExplorerState, "q" | "rad" | "state">,
  srs: Parameters<typeof matchesExplorerState>[1],
  favorites: string[],
): Kanji[] {
  const needle = filters.q.trim().toLowerCase();
  return items.filter((k) => {
    if (needle) {
      const matches =
        k.k === needle ||
        k.on.some((r) => r.includes(needle)) ||
        k.kun.some((r) => r.includes(needle)) ||
        k.en.some((value) => value.toLowerCase().includes(needle)) ||
        k.mn.some((value) => value.toLowerCase().includes(needle));
      if (!matches) return false;
    }
    if (filters.rad !== "all" && k.rad !== filters.rad) return false;
    if (filters.state !== "all" && !matchesExplorerState(k.k, srs, favorites, filters.state)) return false;
    return true;
  });
}

/** `level` нь нэг түвшний дотор эх сангийн дарааллыг хадгална. */
export function sortKanji(items: Kanji[], sort: KanjiSort): Kanji[] {
  const out = items.slice();
  if (sort === "stroke") return out.sort((a, b) => (a.s ?? 99) - (b.s ?? 99));
  if (sort === "grade") return out.sort((a, b) => (a.g ?? 99) - (b.g ?? 99));
  if (sort === "freq") return out.sort((a, b) => (a.f ?? 9999) - (b.f ?? 9999));
  return out;
}

export function selectedKanji(items: Kanji[], sel: string | undefined): Kanji | undefined {
  return sel ? items.find((k) => k.k === sel) : undefined;
}

/** Compound-ийн утга MN/EN эсэхийг ялгана; утгыг өөрчлөхгүй. */
export function glossLanguage(value: string | null | undefined): "mn" | "en" | "unknown" {
  if (!value?.trim()) return "unknown";
  if (/[А-Яа-яӨөҮүЁё]/.test(value)) return "mn";
  if (/[A-Za-z]/.test(value)) return "en";
  return "unknown";
}
