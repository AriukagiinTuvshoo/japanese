/**
 * ЛОКАЛ SNAPSHOT — IndexedDB дээрх автомат нөөц.
 * ------------------------------------------------------------------
 * localStorage нь browser-ийн цэвэрлэлт, private mode, iOS-ийн удаан
 * идэвхгүй байдлын бодлого зэргээс болж бүхэлдээ устаж болно. Тэр үед
 * хэрэглэгчийн SRS, XP, түүх сэргэх арга байхгүй болно.
 *
 * Энэ модуль нь сүүлийн хүчинтэй баримтыг IndexedDB-д хадгалж,
 * localStorage хоосон үед л сэргээнэ. Хэзээ ч localStorage дээрх
 * хүчинтэй баримтыг дарж бичихгүй (`writeDoc`-ийн `allowOverwrite:false`).
 *
 * React-гүй: бүх логик `AsyncKV` интерфэйсээр ажиллана, тиймээс
 * browser-гүйгээр тестлэгдэнэ.
 */
import { decodeDoc, docKeyOf, writeDoc, type KV } from "./storage";
import type { Doc } from "./doc";

/** IndexedDB-ийн хэрэгтэй хэсэг — тестэд санах ойн хувилбар өгнө. */
export interface AsyncKV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
}

export const snapshotKeyOf = (uid: string) => `nd:snap:${uid}`;

/** Баримтыг snapshot болгон хадгална. Алдаа гарвал чимээгүй false. */
export async function saveSnapshot(kv: AsyncKV, uid: string, doc: Doc): Promise<boolean> {
  try {
    await kv.set(snapshotKeyOf(uid), JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}

/** Snapshot-ыг уншина. Гэмтсэн/хоосон бол null. */
export async function readSnapshot(kv: AsyncKV, uid: string): Promise<Doc | null> {
  let raw: string | null = null;
  try {
    raw = await kv.get(snapshotKeyOf(uid));
  } catch {
    return null;
  }
  if (!raw) return null;
  const res = decodeDoc(raw);
  return res.ok ? res.doc : null;
}

/**
 * localStorage-д хүчинтэй баримт байхгүй үед л snapshot-оос сэргээнэ.
 * `restored` — localStorage-д бичигдсэн баримт (эсвэл null).
 */
export async function restoreSnapshot(
  local: KV,
  snap: AsyncKV | null,
  uid: string,
): Promise<Doc | null> {
  if (!snap) return null;

  let existing: string | null = null;
  try {
    existing = local.getItem(docKeyOf(uid));
  } catch {
    existing = null;
  }
  /* Диск дээр хүчинтэй баримт байвал хөндөхгүй — snapshot нь зөвхөн нөөц. */
  if (existing && decodeDoc(existing).ok) return null;

  const doc = await readSnapshot(snap, uid);
  if (!doc) return null;

  const written = writeDoc(local, uid, doc);
  return written.ok ? doc : null;
}

/** Snapshot-ыг устгана (reset/import-ын дараа хуучин төлөв сэргэхээс сэргийлнэ). */
export async function clearSnapshot(kv: AsyncKV | null, uid: string): Promise<void> {
  if (!kv) return;
  try {
    await kv.del(snapshotKeyOf(uid));
  } catch {
    /* нөөц устгаж чадаагүй нь апп-ыг унагаах ёсгүй */
  }
}

/**
 * Browser-ийн IndexedDB дээр суурилсан store. Дэмжигдэхгүй (private mode,
 * SSR, хуучин browser) бол null — апп snapshot-гүйгээр хэвийн ажиллана.
 */
export function openSnapshotStore(): AsyncKV | null {
  if (typeof indexedDB === "undefined") return null;

  const DB_NAME = "nihongo-dojo";
  const STORE = "snapshots";
  let dbp: Promise<IDBDatabase> | null = null;

  const db = () => {
    if (!dbp) {
      dbp = new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("indexeddb unavailable"));
      });
    }
    return dbp;
  };

  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    db().then(
      (d) =>
        new Promise<T>((resolve, reject) => {
          const tx = d.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error ?? new Error("indexeddb request failed"));
        }),
    );

  return {
    async get(key) {
      const v = await run<unknown>("readonly", (s) => s.get(key));
      return typeof v === "string" ? v : null;
    },
    async set(key, value) {
      await run("readwrite", (s) => s.put(value, key));
    },
    async del(key) {
      await run("readwrite", (s) => s.delete(key));
    },
  };
}
