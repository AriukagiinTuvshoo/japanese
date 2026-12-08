/**
 * JSON АХИЦЫН ИМПОРТ — баталгаажуулалт ба нэгтгэх/орлуулах.
 *
 * · Гадаад JSON-ыг ШУУД `setDoc`-д хийхгүй: эхлээд `decodeDoc`-оор schema,
 *   хувилбар, хэлбэрийг шалгана. Хог/массив/ирээдүйн хувилбар татгалзана.
 * · `merge` нь `mergeDocs`-оор SRS/activity-г нэгтгэж, локал ахицыг хадгална.
 * · `replace` нь бүхэлд нь сольж, өмнөх баримтыг store нөөцөлнө.
 * · Хэт том файл (2 MB) татгалзана — localStorage-ийн хязгаарт ойртохгүйн тулд.
 */
import type { Doc } from "./doc";
import { decodeDoc, mergeDocs } from "./storage";

export type ImportMode = "merge" | "replace";

export const MAX_IMPORT_BYTES = 2_000_000;

export interface ImportSummary {
  version: number;
  srsCards: number;
  xp: number;
  activityDays: number;
  updatedAt: number;
  name: string;
}

export type ImportResult =
  | { ok: true; doc: Doc; summary: ImportSummary }
  | { ok: false; reason: "too-large" | "invalid-json" | "not-object" | "future" | "empty"; message: string };

export function summarizeDoc(doc: Doc): ImportSummary {
  return {
    version: doc.v,
    srsCards: Object.keys(doc.srs).length,
    xp: doc.xp,
    activityDays: Object.keys(doc.activity).length,
    updatedAt: doc.updatedAt,
    name: doc.profile.name,
  };
}

export function inspectImport(raw: string): ImportResult {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ok: false, reason: "empty", message: "Файл хоосон байна." };
  }
  if (raw.length > MAX_IMPORT_BYTES) {
    return { ok: false, reason: "too-large", message: "Файл хэт том (2 MB-ээс их)." };
  }
  const res = decodeDoc(raw);
  if (!res.ok) {
    if (res.reason === "future") {
      return {
        ok: false,
        reason: "future",
        message: `Файл шинэ хувилбартай (v${res.futureVersion ?? "?"}) — энэ апп үүнийг нээж чадахгүй.`,
      };
    }
    if (res.reason === "invalid-json") {
      return { ok: false, reason: "invalid-json", message: "JSON уншигдсангүй." };
    }
    return { ok: false, reason: "not-object", message: "Энэ Nihongo Dōjō-гийн нөөц файл биш." };
  }
  return { ok: true, doc: res.doc, summary: summarizeDoc(res.doc) };
}

/** Импортыг хэрэглэх эцсийн баримт. `now` нь тестэд тогтмол. */
export function applyImport(current: Doc, incoming: Doc, mode: ImportMode, now = Date.now()): Doc {
  if (mode === "merge") {
    return { ...mergeDocs(current, incoming), updatedAt: now };
  }
  return { ...incoming, updatedAt: now };
}
