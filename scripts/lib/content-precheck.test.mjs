import { describe, expect, it } from "vitest";
import { precheckItem } from "../content-precheck.mjs";
import { emptyDecisions, setDecision, vocabToItem } from "./golden-review.mjs";

const item = (over = {}) => vocabToItem({
  id: "v1",
  w: "食べる",
  r: "たべる",
  lvl: "N5",
  en: ["to eat"],
  mn: ["идэх"],
  ex: [{ ja: "ご飯を食べる。", mn: "Хоол иднэ." }],
  ...over,
});

const codes = (result) => result.flags.map((f) => f.code);

describe("precheckItem", () => {
  it("цэвэр зүйлд анхааруулга өгөхгүй", () => {
    expect(precheckItem(item()).flags).toEqual([]);
  });

  it("хоосон MN, латин үсэг, кирилл доторх латин үсгийг илрүүлнэ", () => {
    expect(codes(precheckItem(item({ mn: [""] })))).toContain("empty_mn");
    expect(codes(precheckItem(item({ mn: ["to eat"] })))).toContain("latin_leak");
    expect(codes(precheckItem(item({ mn: ["нурааx"] })))).toContain("homoglyph");
  });

  it("жишээ өгүүлбэрийн MN дутуу, эсвэл өгүүлбэрт үг байхгүйг илрүүлнэ", () => {
    expect(codes(precheckItem(item({ ex: [{ ja: "ご飯を食べる。", mn: "" }] })))).toContain("example_missing_mn");
    expect(codes(precheckItem(item({ ex: [{ ja: "飲み物をください。", mn: "Ундаа өгнө үү." }] })))).toContain("example_word_missing");
  });

  it("хүндэтгэл vs дотно хэлбэрийн зөрүүг илрүүлнэ", () => {
    const result = precheckItem(item({ ex: [{ ja: "何を食べますか。", mn: "Чи юу иддэг вэ?" }] }));
    expect(codes(result)).toContain("register_mismatch");
  });

  it("EN 'to …' боловч MN үйл үгийн төгсгөлгүй бол pos_cue_missing", () => {
    const result = precheckItem(item({ mn: ["хоол"] }));
    expect(codes(result)).toContain("pos_cue_missing");
  });

  it("зөвхөн механик зайд suggestedMn өгнө, бусад үед null", () => {
    const spaced = precheckItem(item({ mn: ["идэх  (хоол)"] }));
    expect(spaced.suggestedMn).toBe("идэх (хоол)");
    expect(precheckItem(item()).suggestedMn).toBeNull();
  });

  it("precheck нь шийдвэрийн store-т хүрэхгүй (цэвэр функц)", () => {
    const store = emptyDecisions();
    const before = JSON.stringify(store);
    precheckItem(item({ mn: ["to eat"] }));
    expect(JSON.stringify(store)).toBe(before);
    // AI-ийн санал хүний шийдвэр болж хувирахгүй.
    expect(Object.keys(store.decisions)).toHaveLength(0);
    expect(Object.keys(setDecision(emptyDecisions(), item(), { status: "approved" }).decisions)).toHaveLength(1);
  });
});
