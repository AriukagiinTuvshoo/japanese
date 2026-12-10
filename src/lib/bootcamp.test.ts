import { describe, expect, it } from "vitest";
import { bootcampProgress, dayPassed, dayPct, loadBootcamp, nextDay, saveRun, type DayRun } from "./bootcamp";

const days = [
  { day: 1, passTargetPct: 67 },
  { day: 2, passTargetPct: 70 },
  { day: 3, passTargetPct: 70 },
];

const run = (day: number, correct: number, total: number, at = 1): DayRun => ({ day, correct, total, at });

describe("7 хоногийн хөтөлбөрийн явц", () => {
  it("зорилтот хувьд хүрвэл тэнцэнэ", () => {
    expect(dayPassed(days[0], 50, 75)).toBe(true); // 67%
    expect(dayPassed(days[0], 49, 75)).toBe(false); // 65%
    expect(dayPct(0, 0)).toBe(0);
  });

  it("хамгийн сайн гүйцэтгэлээр өдрийг тэнцсэн гэж тоолно", () => {
    const p = bootcampProgress([run(1, 30, 75), run(1, 60, 75, 2)], days);
    expect(p.done.has(1)).toBe(true);
    expect(p.best[1].correct).toBe(60);
    expect(p.passed).toBe(1);
    expect(p.total).toBe(3);
  });

  it("бууруулсан гүйцэтгэл тэнцсэнийг буцаахгүй", () => {
    const p = bootcampProgress([run(1, 60, 75, 1), run(1, 10, 75, 2)], days);
    expect(p.done.has(1)).toBe(true);
  });

  it("дараагийн өдөр — эхний тэнцээгүй өдөр", () => {
    expect(nextDay([], days)).toBe(1);
    expect(nextDay([run(1, 60, 75)], days)).toBe(2);
    expect(nextDay([run(1, 60, 75), run(2, 60, 80), run(3, 40, 44)], days)).toBeNull();
  });

  it("localStorage-д хадгалж, дахин уншина", () => {
    const store = (() => {
      const m = new Map<string, string>();
      return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    })();
    expect(loadBootcamp(store).runs).toEqual([]);
    saveRun(run(1, 50, 75), store);
    expect(loadBootcamp(store).runs).toHaveLength(1);
    expect(loadBootcamp(store).runs[0].correct).toBe(50);
  });

  it("гэмтсэн JSON-ыг аюулгүй үл тоомсорлоно", () => {
    const store = { getItem: () => "{oops", setItem: () => {} };
    expect(loadBootcamp(store).runs).toEqual([]);
  });
});
