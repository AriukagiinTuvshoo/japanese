import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  contentHash, emptyDecisions, itemStatus, loadDecisions, parseDecisions, reviewSummary,
  serializeDecisions, setDecision, undoLastDecision, vocabToItem, writeDecisions, DECISIONS_FILE,
} from "./golden-review.mjs";

const vocab = (over = {}) => ({
  id: "v-eat",
  w: "食べる",
  r: "たべる",
  lvl: "N5",
  en: ["to eat"],
  mn: ["идэх"],
  ex: [{ ja: "ご飯を食べる。", mn: "Хоол иднэ." }],
  ...over,
});

const goldenOf = (...ids) => ({ version: 1, items: ids.map((id) => ({ id, lvl: "N5" })) });

const tmpRoots = [];
const tmpRoot = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "golden-review-"));
  tmpRoots.push(dir);
  return dir;
};
afterEach(() => {
  while (tmpRoots.length) fs.rmSync(tmpRoots.pop(), { recursive: true, force: true });
});

describe("contentHash", () => {
  it("ижил агуулгад детерминистик, талбарын дараалал/илүүдэл зайд мэдрэмтгий бус", () => {
    const a = vocabToItem(vocab());
    const b = vocabToItem(vocab({
      w: "  食べる ",
      r: "たべる",
      mn: [" идэх "],
      ex: [{ ja: "ご飯を食べる。", mn: " Хоол иднэ. " }],
    }));
    expect(contentHash(a)).toBe(contentHash(b));
    expect(contentHash(a)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("фуригана markup хэшийг өөрчлөхгүй", () => {
    const plain = vocabToItem(vocab({ ex: [{ ja: "ご飯を食べる。", mn: "Хоол иднэ." }] }));
    const marked = vocabToItem(vocab({ ex: [{ ja: "{ご飯|ごはん}を{食べる|たべる}。", mn: "Хоол иднэ." }] }));
    expect(contentHash(marked)).toBe(contentHash(plain));
  });

  it("бичээс, уншлага, MN утга, жишээ, түвшин өөрчлөгдвөл хэш өөрчлөгдөнө", () => {
    const base = contentHash(vocabToItem(vocab()));
    expect(contentHash(vocabToItem(vocab({ w: "飲む" })))).not.toBe(base);
    expect(contentHash(vocabToItem(vocab({ r: "のむ" })))).not.toBe(base);
    expect(contentHash(vocabToItem(vocab({ mn: ["уух"] })))).not.toBe(base);
    expect(contentHash(vocabToItem(vocab({ ex: [{ ja: "ご飯を食べる。", mn: "Хоол иднэ." }, { ja: "パンを食べる。", mn: "Талх иднэ." }] })))).not.toBe(base);
    expect(contentHash(vocabToItem(vocab({ lvl: "N4" })))).not.toBe(base);
  });
});

describe("setDecision / itemStatus", () => {
  it("approved нь тухайн үеийн MN-ыг audit-д хадгална", () => {
    const item = vocabToItem(vocab());
    const store = setDecision(emptyDecisions(), item, { status: "approved" });
    const decision = store.decisions[item.id];
    expect(decision.status).toBe("approved");
    expect(decision.mn).toBe("идэх");
    expect(decision.source).toBe("human-review-surface");
    expect(decision.contentHash).toBe(contentHash(item));
    expect(itemStatus(item, store).status).toBe("approved");
  });

  it("контент өөрчлөгдвөл хуучин зөвшөөрөл stale болно", () => {
    const item = vocabToItem(vocab());
    const store = setDecision(emptyDecisions(), item, { status: "approved" });
    const changed = vocabToItem(vocab({ mn: ["хоол идэх"] }));
    expect(itemStatus(changed, store)).toMatchObject({ status: "stale", reason: "контент өөрчлөгдсөн" });
  });

  it("edited нь MN-гүй бол алдаа, rejected нь зөвхөн мэдэгдэх шалтгаан авна", () => {
    const item = vocabToItem(vocab());
    expect(() => setDecision(emptyDecisions(), item, { status: "edited", mn: "  " })).toThrow();
    expect(() => setDecision(emptyDecisions(), item, { status: "rejected", reason: "дураараа" })).toThrow();
    const store = setDecision(emptyDecisions(), item, { status: "rejected", reason: "орчуулга буруу" });
    expect(store.decisions[item.id].reason).toBe("орчуулга буруу");
    expect(store.decisions[item.id].mn).toBeNull();
  });

  it("AI/автомат статусыг хүлээж авахгүй", () => {
    const item = vocabToItem(vocab());
    expect(() => setDecision(emptyDecisions(), item, { status: "auto" })).toThrow();
    expect(() => setDecision(emptyDecisions(), item, { status: "reviewed" })).toThrow();
  });

  it("шийдвэр хадгалах → унших нь ижил (disk persistence)", () => {
    const root = tmpRoot();
    const item = vocabToItem(vocab());
    const store = setDecision(emptyDecisions(), item, { status: "edited", mn: "хоол идэх" });
    const file = writeDecisions(root, store);
    expect(file).toBe(path.resolve(root, DECISIONS_FILE));
    expect(loadDecisions(root)).toEqual(store);
    expect(fs.readFileSync(file, "utf8").endsWith("\n")).toBe(true);
  });

  it("U — сүүлийн шийдвэрийг буцааж өмнөхийг сэргээнэ", () => {
    const item = vocabToItem(vocab());
    const approved = setDecision(emptyDecisions(), item, { status: "approved" });
    const edited = setDecision(approved, item, { status: "edited", mn: "идэх (хоол)" });
    const { store, undone } = undoLastDecision(edited);
    expect(undone.id).toBe(item.id);
    expect(store.decisions[item.id].status).toBe("approved");
    const empty = undoLastDecision(emptyDecisions());
    expect(empty.undone).toBeNull();
  });
});

describe("reviewSummary", () => {
  it("ерөнхий тоо, зөвшөөрлийн дутууг зөв бодно", () => {
    const golden = goldenOf("a", "b", "c", "d");
    const live = new Map([
      ["a", vocabToItem(vocab({ id: "a" }))],
      ["b", vocabToItem(vocab({ id: "b" }))],
      ["c", vocabToItem(vocab({ id: "c" }))],
      ["d", vocabToItem(vocab({ id: "d" }))],
    ]);
    let store = emptyDecisions();
    store = setDecision(store, live.get("a"), { status: "approved" });
    store = setDecision(store, live.get("b"), { status: "edited", mn: "идэх" });
    store = setDecision(store, live.get("c"), { status: "rejected", reason: "жишээ муу" });
    const summary = reviewSummary(golden, live, store);
    expect(summary).toMatchObject({ total: 4, approved: 1, edited: 1, rejected: 1, pending: 1, stale: 0 });
    expect(summary.reviewed).toBe(3);
    expect(summary.valid).toBe(2);
    expect(summary.remainingForApproval).toBe(2);
    expect(summary.readyForTts).toBe(false);
  });

  it("stale шийдвэр хүчингүй — TTS бэлэн болохгүй", () => {
    const golden = goldenOf("a", "b");
    const original = vocabToItem(vocab({ id: "a" }));
    const live = new Map([
      ["a", vocabToItem(vocab({ id: "a", mn: ["хоол идэх"] }))],
      ["b", vocabToItem(vocab({ id: "b" }))],
    ]);
    let store = setDecision(emptyDecisions(), original, { status: "approved" });
    store = setDecision(store, live.get("b"), { status: "approved" });
    const summary = reviewSummary(golden, live, store);
    expect(summary.stale).toBe(1);
    expect(summary.readyForTts).toBe(false);
    expect(summary.staleIds).toEqual(["a"]);
  });

  it("бүх зүйл approved/edited болмогц бэлэн", () => {
    const golden = goldenOf("a", "b");
    const live = new Map([
      ["a", vocabToItem(vocab({ id: "a" }))],
      ["b", vocabToItem(vocab({ id: "b" }))],
    ]);
    let store = setDecision(emptyDecisions(), live.get("a"), { status: "approved" });
    store = setDecision(store, live.get("b"), { status: "edited", mn: "идэх" });
    const summary = reviewSummary(golden, live, store);
    expect(summary.readyForTts).toBe(true);
    expect(summary.remainingForApproval).toBe(0);
    expect(summary.byLevel.N5).toMatchObject({ total: 2, approved: 1, edited: 1 });
  });

  it("эх контент олдоогүй зүйл pending болно, шийдвэртэй бол stale", () => {
    const golden = goldenOf("a", "ghost");
    const live = new Map([["a", vocabToItem(vocab({ id: "a" }))]]);
    let store = setDecision(emptyDecisions(), vocabToItem(vocab({ id: "ghost" })), { status: "approved" });
    const summary = reviewSummary(golden, live, store);
    expect(summary.stale).toBe(1);
    expect(summary.readyForTts).toBe(false);
    store = emptyDecisions();
    expect(reviewSummary(golden, live, store).pending).toBe(2);
  });
});

describe("decision store validation", () => {
  it("тогтвортой дараалалтай JSON, roundtrip", () => {
    const item = vocabToItem(vocab());
    const store = setDecision(setDecision(emptyDecisions(), item, { status: "approved" }), vocabToItem(vocab({ id: "aa" })), { status: "approved" });
    const text = serializeDecisions(store);
    expect(text.indexOf('"aa"')).toBeLessThan(text.indexOf('"v-eat"'));
    expect(parseDecisions(text)).toEqual(store);
  });

  it("source human-review-surface биш, эсвэл танихгүй статус/хэш → алдаа", () => {
    const item = vocabToItem(vocab());
    const good = setDecision(emptyDecisions(), item, { status: "approved" });
    const clone = (mutate) => {
      const copy = JSON.parse(JSON.stringify(good));
      mutate(copy);
      return JSON.stringify(copy);
    };
    expect(() => parseDecisions(clone((c) => { c.decisions[item.id].source = "ai_precheck"; }))).toThrow();
    expect(() => parseDecisions(clone((c) => { c.decisions[item.id].status = "auto"; }))).toThrow();
    expect(() => parseDecisions(clone((c) => { c.decisions[item.id].contentHash = "x"; }))).toThrow();
    expect(() => parseDecisions("not json")).toThrow();
  });
});
