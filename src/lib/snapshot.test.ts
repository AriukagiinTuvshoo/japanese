import { describe, expect, it } from "vitest";
import { freshDoc, type Doc } from "./doc";
import { docKeyOf, readDoc, type KV } from "./storage";
import {
  clearSnapshot, readSnapshot, restoreSnapshot, saveSnapshot, snapshotKeyOf, type AsyncKV,
} from "./snapshot";

/** Санах ойн localStorage. */
function memKv(init: Record<string, string> = {}): KV & { map: Map<string, string> } {
  const map = new Map(Object.entries(init));
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

/** Санах ойн IndexedDB. */
function memAsync(init: Record<string, string> = {}): AsyncKV & { map: Map<string, string> } {
  const map = new Map(Object.entries(init));
  return {
    map,
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => { map.set(k, v); },
    del: async (k) => { map.delete(k); },
  };
}

const docWith = (patch: Partial<Doc>): Doc => ({ ...freshDoc(), ...patch });

describe("saveSnapshot / readSnapshot", () => {
  it("round-trips a document", async () => {
    const snap = memAsync();
    const doc = docWith({ xp: 1234, updatedAt: 1_700_000_000_000 });

    expect(await saveSnapshot(snap, "local", doc)).toBe(true);
    expect(snap.map.has(snapshotKeyOf("local"))).toBe(true);

    const got = await readSnapshot(snap, "local");
    expect(got?.xp).toBe(1234);
    expect(got?.updatedAt).toBe(1_700_000_000_000);
  });

  it("separates users", async () => {
    const snap = memAsync();
    await saveSnapshot(snap, "a", docWith({ xp: 1 }));
    await saveSnapshot(snap, "b", docWith({ xp: 2 }));

    expect((await readSnapshot(snap, "a"))?.xp).toBe(1);
    expect((await readSnapshot(snap, "b"))?.xp).toBe(2);
  });

  it("returns null for a corrupt snapshot instead of throwing", async () => {
    const snap = memAsync({ [snapshotKeyOf("local")]: "{not json" });
    expect(await readSnapshot(snap, "local")).toBeNull();
  });

  it("returns null for an unknown user", async () => {
    expect(await readSnapshot(memAsync(), "nobody")).toBeNull();
  });

  it("reports failure when the store rejects", async () => {
    const failing: AsyncKV = {
      get: async () => null,
      set: async () => { throw new Error("quota"); },
      del: async () => {},
    };
    expect(await saveSnapshot(failing, "local", freshDoc())).toBe(false);
  });
});

describe("restoreSnapshot", () => {
  it("restores into an empty localStorage", async () => {
    const local = memKv();
    const snap = memAsync();
    const doc = docWith({ xp: 99, updatedAt: 42 });
    await saveSnapshot(snap, "local", doc);

    const restored = await restoreSnapshot(local, snap, "local");
    expect(restored?.xp).toBe(99);

    /* Локалд ч бичигдсэн байх ёстой. */
    const disk = readDoc(memKv(Object.fromEntries(local.map)), "local");
    expect(disk.status).toBe("ok");
    expect(disk.doc?.xp).toBe(99);
  });

  it("never overwrites a valid local document", async () => {
    const current = docWith({ xp: 5, updatedAt: 10 });
    const local = memKv({ [docKeyOf("local")]: JSON.stringify(current) });
    const snap = memAsync();
    await saveSnapshot(snap, "local", docWith({ xp: 900, updatedAt: 11 }));

    expect(await restoreSnapshot(local, snap, "local")).toBeNull();
    expect(local.getItem(docKeyOf("local"))).toBe(JSON.stringify(current));
  });

  it("does not overwrite corrupt local data (readDoc backs it up instead)", async () => {
    const local = memKv({ [docKeyOf("local")]: "{{{ broken" });
    const snap = memAsync();
    await saveSnapshot(snap, "local", freshDoc());

    expect(await restoreSnapshot(local, snap, "local")).toBeNull();
    expect(local.getItem(docKeyOf("local"))).toBe("{{{ broken");
  });

  it("is a no-op when IndexedDB is unavailable", async () => {
    const local = memKv();
    expect(await restoreSnapshot(local, null, "local")).toBeNull();
    expect(local.map.size).toBe(0);
  });
});

describe("clearSnapshot", () => {
  it("removes only that user's snapshot", async () => {
    const snap = memAsync();
    await saveSnapshot(snap, "a", freshDoc());
    await saveSnapshot(snap, "b", freshDoc());

    await clearSnapshot(snap, "a");
    expect(await readSnapshot(snap, "a")).toBeNull();
    expect(await readSnapshot(snap, "b")).not.toBeNull();
  });

  it("tolerates a missing store", async () => {
    await expect(clearSnapshot(null, "local")).resolves.toBeUndefined();
  });
});
