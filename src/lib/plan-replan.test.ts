import { describe, expect, it } from "vitest";
import {
  CATCH_UP_MAX_LAG_DAYS, CATCH_UP_MAX_LOAD_PCT, PLAN_MIN_DAYS,
  dailyQuota, paceOf,   planCatchUp, planDailyLoad, rebaselinePlanDays, scaleQuota, shiftPlan, zeroQuota,
  type PlanContent,
} from "./plan";
import type { CurriculumState } from "./doc";

const content: PlanContent = { vocab: 1000, kanji: 300, grammar: 120, reading: 30, listening: 4 };

describe("planCatchUp — бодит гүйцэлт", () => {
  it("хоцролтгүй бол on-track, ямар ч төлөвлөлт санал болгохгүй", () => {
    const v = planCatchUp({ day: 5, doneDays: 4, days: 30 });
    expect(v.status).toBe("on-track");
    expect(v.lag).toBe(0);
  });

  it("бага зэрэг хоцорч, 200%-ийн дотор гүйцэх боломжтой бол catch-up", () => {
    /* day 10, 7 өдөр дууссан → 2 хоног хоцорсон, үлдсэн 111 хоногт ~102%. */
    const v = planCatchUp({ day: 10, doneDays: 7, days: 120 });
    expect(v.status).toBe("catch-up");
    expect(v.lag).toBe(2);
    expect(v.loadPct).toBeLessThanOrEqual(CATCH_UP_MAX_LOAD_PCT);
    expect(v.loadPct).toBeGreaterThan(100);
  });

  it("сүүлийн өдөр (45/45, 1 өдөр дууссан) дээр «гүйцнэ» гэж ХЭЗЭЭ Ч хэлэхгүй", () => {
    const v = planCatchUp({ day: 45, doneDays: 1, days: 45 });
    expect(v.status).toBe("rebaseline");
    expect(v.reason).toBe("final-day");
    expect(v.lag).toBe(43);
  });

  it("7-оос олон хоног хоцорсон бол математик боломжтой ч rebaseline (late)", () => {
    const v = planCatchUp({ day: 20, doneDays: 11, days: 365 });
    expect(v.lag).toBeGreaterThan(CATCH_UP_MAX_LAG_DAYS);
    expect(v.status).toBe("rebaseline");
    expect(v.reason).toBe("late");
  });

  it("200%-иас дээш ачаалал шаардвал rebaseline (impossible)", () => {
    /* day 13, 7 өдөр дууссан → 5 хоцролт, 3 хоногт 8 өдрийн ажил → ~267%. */
    const v = planCatchUp({ day: 13, doneDays: 7, days: 15 });
    expect(v.status).toBe("rebaseline");
    expect(v.reason).toBe("impossible");
    expect(v.loadPct).toBeGreaterThan(CATCH_UP_MAX_LOAD_PCT);
  });
});

describe("rebaselinePlanDays — үлдсэн ажлыг өнөөдрөөс хуваарилах", () => {
  it("зөвхөн үлдсэн ажлын өдрүүдийг үлдээнэ (хийсэн ажил хөндөгдөхгүй)", () => {
    expect(rebaselinePlanDays(120, 5)).toBe(115);
    expect(rebaselinePlanDays(45, 1)).toBe(44);
    expect(rebaselinePlanDays(45, 0)).toBe(45);
  });

  it("хугацаа 14 хоногоос доош болохгүй", () => {
    expect(PLAN_MIN_DAYS).toBe(14);
    expect(rebaselinePlanDays(14, 13)).toBe(PLAN_MIN_DAYS);
  });
});

describe("shiftPlan — curriculum-ийг өнөөдрөөс эхлүүлнэ", () => {
  const base: CurriculumState = {
    level: "N4",
    days: 45,
    startedAt: 1_700_000_000_000,
    done: { 1: { at: 1_700_000_100_000, vocab: 10, kanji: 3, grammar: 2, reading: 0, listening: 1 } },
  };

  it("level, done-ыг хадгалж, огноо ба хугацааг шинэчилнэ", () => {
    const next = shiftPlan(base, 44, 1_800_000_000_000);
    expect(next.level).toBe("N4");
    expect(next.done).toEqual(base.done);
    expect(next.days).toBe(44);
    expect(next.startedAt).toBe(1_800_000_000_000);
  });
});

describe("planDailyLoad — Plan ба Pace нэг тоо", () => {
  it("хадгалагдсан минут байхгүй ч ойрын preset-ийн ЗОРИЛТЫГ буцаана", () => {
    /* Хуучин 45 мин — Home/Sidebar/Plan бүгд 30 мин (steady) гэж харна. */
    expect(planDailyLoad(content, 120, 45).targetMinutes).toBe(30);
    expect(planDailyLoad(content, 120, 45).scale).toBe(paceOf(45).scale);
  });

  it("preset бүр өөрийн минут, scale-тайгаа таарна", () => {
    for (const minutes of [15, 30, 60]) {
      const load = planDailyLoad(content, 120, minutes);
      expect(load.targetMinutes).toBe(minutes);
      expect(load.scale).toBe(paceOf(minutes).scale);
      expect(load.quota).toEqual(dailyQuota(content, 120));
    }
    expect(zeroQuota()).toEqual({ vocab: 0, kanji: 0, grammar: 0, reading: 0, listening: 0 });
  });

  it("хуваарийн квот ч мөн pace-аар scale болно", () => {
    const quota = dailyQuota(content, 120);
    expect(scaleQuota(quota, 2).vocab).toBe(quota.vocab * 2);
    expect(scaleQuota(quota, 0.5).vocab).toBe(Math.round(quota.vocab * 0.5));
    expect(scaleQuota(quota, 1)).toEqual(quota);
    /* 0/NaN нь 1 — квотыг санамсаргүй тэглэхгүй. */
    expect(scaleQuota(quota, 0)).toEqual(quota);
    expect(scaleQuota(quota, Number.NaN)).toEqual(quota);
  });
});
