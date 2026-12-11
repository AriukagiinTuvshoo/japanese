import { describe, expect, it } from "vitest";
import { stripRuby, ttsPlainText } from "./listening-tts-text.mjs";

describe("stripRuby", () => {
  it("фуригана markup-ыг задалж зөвхөн бичээсийг үлдээнэ", () => {
    expect(stripRuby("{今日|きょう}は晴れです。")).toBe("今日は晴れです。");
    expect(stripRuby("{お願い|おねがい}します")).toBe("お願いします");
  });

  it("markup-гүй текстэд хүрэхгүй", () => {
    expect(stripRuby("そのほかのご案内")).toBe("そのほかのご案内");
  });
});

describe("ttsPlainText", () => {
  it("япон үсгийн хоорондын зайг авна", () => {
    expect(ttsPlainText("そのほか の ご案内")).toBe("そのほかのご案内");
    expect(ttsPlainText("きょう は はれ")).toBe("きょうははれ");
  });

  it("олон зай, табуляц, мөрийн таслалыг нэг зай болгоно", () => {
    expect(ttsPlainText("  はい。\n\n  そうです。\t")).toBe("はい。そうです。");
  });

  it("цэг таслалын эргэн тойрны зайг авна", () => {
    expect(ttsPlainText("はい 、 そう です 。")).toBe("はい、そうです。");
    expect(ttsPlainText("「 東京 」 へ")).toBe("「東京」へ");
  });

  it("ruby-г задалж, кана хоорондын зайг авна", () => {
    expect(ttsPlainText("{今日|きょう} は 晴れ です 。")).toBe("今日は晴れです。");
  });

  it("латин үг, тоо хоорондын зайг хөндөхгүй", () => {
    expect(ttsPlainText("JLPT N2 の 試験")).toBe("JLPT N2 の試験");
    expect(ttsPlainText("3 4 5")).toBe("3 4 5");
  });

  it("хоосон, undefined утгыг аюулгүй боловсруулна", () => {
    expect(ttsPlainText("")).toBe("");
    expect(ttsPlainText(undefined)).toBe("");
    expect(ttsPlainText(null)).toBe("");
    expect(ttsPlainText("   \n  ")).toBe("");
  });
});
