import { describe, expect, it } from "vitest";
import { ui } from "./i18n";

describe("UI translations", () => {
  it("keeps Mongolian and English keys in sync", () => {
    expect(Object.keys(ui.en).sort()).toEqual(Object.keys(ui.mn).sort());
  });

  it("labels mistake records and remaining reviews separately", () => {
    expect(ui.mn.mistakeCountsLabel(1, 4)).toContain("1 бичлэг");
    expect(ui.mn.mistakeCountsLabel(1, 4)).toContain("4 давталт");
    expect(ui.en.mistakeCountsLabel(1, 4)).toContain("1 records");
    expect(ui.en.mistakeCountsLabel(1, 4)).toContain("4 reviews left");
  });

  it("has local-only account copy in both languages", () => {
    expect(ui.mn.localOnlyTitle.length).toBeGreaterThan(0);
    expect(ui.en.localOnlyTitle.length).toBeGreaterThan(0);
    expect(ui.mn.localOnlyPageSub.length).toBeGreaterThan(0);
    expect(ui.en.localOnlyPageSub.length).toBeGreaterThan(0);
  });

  it("keeps local-only backup controls available in both languages", () => {
    expect(ui.mn.localOnlyChip).toBe("Энэ төхөөрөмж");
    expect(ui.en.localOnlyChip).toBe("This device");
    expect(ui.mn.fileBackup).toContain("Файлаар");
    expect(ui.mn.downloadBtn).toContain(".json");
    expect(ui.mn.restoreBtn).toContain("Сэргээх");
    expect(ui.en.restoreBtn).toContain("Restore");
  });

  it("uses plain localized app titles and paired Japanese terms", () => {
    expect(ui.mn.appTitle).toBe("Nihongo Dōjō — Япон хэлний сургалт (N5–N1)");
    expect(ui.en.appTitle).toBe("Nihongo Dōjō — Japanese Study Platform (N5–N1)");
    expect(ui.mn.bookCoverTitle).toBe("Япон хэлний сурах ном");
    expect(ui.en.bookCoverTitle).toBe("Japanese Study Book");
    expect(ui.mn.termKanji).toBe("Ханз (漢字)");
    expect(ui.en.termKanji).toBe("Kanji (漢字)");
    expect(ui.mn.bookGrammar).toBe("Дүрэм (文法)");
    expect(ui.en.bookGrammar).toBe("Grammar (文法)");
    expect(ui.mn.n2Listening).toBe("Сонсгол (聴解)");
    expect(ui.en.n2Listening).toBe("Listening (聴解)");
  });
});
