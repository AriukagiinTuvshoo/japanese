import { describe, expect, it } from "vitest";
import {
  DEFAULT_PACE, PACE_PRESETS, dailyQuota, paceOf, planMission, zeroQuota,
  type PlanContent,
} from "./plan";
import { reviewProgress } from "./today";

const content: PlanContent = { vocab: 1000, kanji: 300, grammar: 120, reading: 30, listening: 0 };
const done = () => ({ ...zeroQuota(), vocab: 0, kanji: 0, grammar: 0, reading: 0, listening: 0 });

describe("pace presets", () => {
  it("offers light / steady / intense at 15 / 30 / 60 minutes", () => {
    expect(PACE_PRESETS.map((p) => [p.id, p.minutes])).toEqual([
      ["light", 15],
      ["steady", 30],
      ["intense", 60],
    ]);
    expect(DEFAULT_PACE.minutes).toBe(30);
    expect(DEFAULT_PACE.id).toBe("steady");
  });

  it("maps stored minutes to the nearest preset", () => {
    expect(paceOf(15).id).toBe("light");
    expect(paceOf(30).id).toBe("steady");
    expect(paceOf(60).id).toBe("intense");
    expect(paceOf(16).id).toBe("light");
    expect(paceOf(59).id).toBe("intense");
    /* Хуучин 45 мин — хоёр талдаа тэнцүү тул тогтвортой (30) сонгогдоно. */
    expect(paceOf(45).id).toBe("steady");
    expect(paceOf(0).id).toBe("steady");
    expect(paceOf(Number.NaN).id).toBe("steady");
    expect(paceOf(undefined).id).toBe("steady");
  });

  it("scales mission targets by the preset", () => {
    const base = {
      quota: dailyQuota(content, 30),
      content,
      coverage: zeroQuota(),
      done: done(),
      level: "N5" as const,
    };
    const steady = planMission(base).find((i) => i.id === "vocab")!.target;
    const light = planMission({ ...base, scale: paceOf(15).scale }).find((i) => i.id === "vocab")!.target;
    const intense = planMission({ ...base, scale: paceOf(60).scale }).find((i) => i.id === "vocab")!.target;
    expect(steady).toBe(34);
    expect(light).toBe(Math.round(34 * 0.5));
    expect(intense).toBe(Math.min(1000, 34 * 2));
  });

  it("never drops a non-empty section or exceeds the remaining content", () => {
    const light = paceOf(15).scale;
    const items = planMission({
      quota: { ...zeroQuota(), vocab: 1, reading: 40 },
      content: { ...content, vocab: 5, reading: 3 },
      coverage: zeroQuota(),
      done: done(),
      level: "N5",
      scale: light,
    });
    expect(items.find((i) => i.id === "vocab")?.target).toBe(1);
    expect(items.find((i) => i.id === "reading")?.target).toBe(3);
    expect(items.some((i) => i.id === "listening")).toBe(false);
  });

  it("caps today's reviews by the preset limit", () => {
    /* 40 карт хугацаа хэтэрсэн ч «0/15» — 40 биш. */
    expect(reviewProgress({ reviews: 0, newCards: 0 }, 40, 15)).toEqual({ target: 15, done: 0 });
    /* 15 давталтын дараа дуусна. */
    expect(reviewProgress({ reviews: 15, newCards: 0 }, 25, 15)).toEqual({ target: 15, done: 15 });
    /* Нэг карт хэтэрсэн бол «0/1». */
    expect(reviewProgress({ reviews: 0, newCards: 0 }, 1, 15)).toEqual({ target: 1, done: 0 });
    /* Хязгааргүй үед хуучин зан төлөв. */
    expect(reviewProgress({ reviews: 3, newCards: 0 }, 5)).toEqual({ target: 8, done: 3 });
  });
});
