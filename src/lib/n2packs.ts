/**
 * N2 БАГЦ АЧААЛАГЧ — асуултын банкыг зөвхөн хэрэгтэй үед dynamic import-аар.
 * ------------------------------------------------------------------------
 * Home-ийн анхны bundle-д 700KB+ банк орохгүйн тулд `questions.json`-ыг
 * динамик import хийнэ. Manifest жижиг (24KB) тул статикаар уншина.
 */
import manifestRaw from "../data/exams/n2/manifest.json";
import type { BootcampDayMeta, N2Manifest, PackMeta, PackQuestion } from "./examPack";
import { toExamQuestion } from "./examPack";
import type { Question } from "./study";

export const N2_MANIFEST = manifestRaw as unknown as N2Manifest;

let bankPromise: Promise<PackQuestion[]> | null = null;
let bankCache: PackQuestion[] | null = null;
let byId: Map<string, PackQuestion> | null = null;

/** Бүх N2 асуултын банк — эхний дуудалт дээр lazy chunk ачаална. */
export function loadN2Bank(): Promise<PackQuestion[]> {
  if (!bankPromise) {
    bankPromise = import("../data/exams/n2/questions.json")
      .then((m) => {
        const list = ((m as { default?: PackQuestion[] }).default ?? m) as PackQuestion[];
        bankCache = list;
        return list;
      })
      .catch((e) => {
        bankPromise = null;
        throw e;
      });
  }
  return bankPromise;
}

function index(list: PackQuestion[]): Map<string, PackQuestion> {
  if (!byId || bankCache !== list) byId = new Map(list.map((q) => [q.id, q]));
  return byId;
}

/** Багцын асуултууд — manifest-ийн id дарааллаар. */
export async function loadN2Pack(packId: string): Promise<Question[]> {
  const pack = N2_MANIFEST.packs.find((p) => p.id === packId);
  if (!pack) throw new Error(`N2 багц олдсонгүй: ${packId}`);
  const bank = await loadN2Bank();
  const map = index(bank);
  return pack.questionIds.map((id) => map.get(id)).filter((q): q is PackQuestion => !!q).map(toExamQuestion);
}

/** 7 хоногийн хөтөлбөрийн нэг өдрийн асуултууд. */
export async function loadN2Day(day: number): Promise<Question[]> {
  const meta = N2_MANIFEST.bootcamp.find((d) => d.day === day);
  if (!meta) throw new Error(`Хөтөлбөрийн өдөр олдсонгүй: ${day}`);
  const bank = await loadN2Bank();
  const map = index(bank);
  return meta.questionIds.map((id) => map.get(id)).filter((q): q is PackQuestion => !!q).map(toExamQuestion);
}

export function n2PackMeta(packId: string): PackMeta | undefined {
  return N2_MANIFEST.packs.find((p) => p.id === packId);
}

export function n2DayMeta(day: number): BootcampDayMeta | undefined {
  return N2_MANIFEST.bootcamp.find((d) => d.day === day);
}

/** Багц дахь түүхий асуулт — тест ба шинжилгээнд. */
export async function loadN2Questions(packId: string): Promise<PackQuestion[]> {
  const pack = n2PackMeta(packId);
  if (!pack) return [];
  const bank = await loadN2Bank();
  const map = index(bank);
  return pack.questionIds.map((id) => map.get(id)).filter((q): q is PackQuestion => !!q);
}
