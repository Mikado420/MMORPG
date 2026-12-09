import { describe, expect, it } from "vitest";
import {
  BALANCE_GEAR_TIERS,
  BALANCE_PLUS_LEVELS,
  BALANCE_SKILL_SPEEDUP_MAX,
  BALANCE_SKILL_SPEEDUP_MEAN,
  BALANCE_SKILL_SPEEDUP_MIN,
} from "@mmorpg/shared";
import { JOBS, timeToKill } from "../test/killTime.js";

// L3：スキルも使うと、通常攻撃だけより同じ敵を約1.5〜2倍速く倒せる（聖職者は攻撃スキルが主役ではないので除く）
describe("スキルを使うと速く倒せる", () => {
  const cases = BALANCE_GEAR_TIERS.flatMap((_, tier) => BALANCE_PLUS_LEVELS.map((plus) => [tier, plus] as const));
  const ratios: number[] = [];
  it.each(cases)("通常攻撃だけ ÷ スキルも使う（段階 %i・+%i）", (tier, plus) => {
    for (const job of JOBS.filter((j) => j !== "cleric")) {
      const r = timeToKill(job, tier, plus, undefined, true) / timeToKill(job, tier, plus);
      ratios.push(r);
      expect(r, `${job} ${r.toFixed(2)}`).toBeGreaterThanOrEqual(BALANCE_SKILL_SPEEDUP_MIN);
      expect(r, `${job} ${r.toFixed(2)}`).toBeLessThanOrEqual(BALANCE_SKILL_SPEEDUP_MAX);
    }
  });
  it("全部の平均は約1.5〜2倍", () => {
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    expect(mean).toBeGreaterThanOrEqual(BALANCE_SKILL_SPEEDUP_MEAN[0]);
    expect(mean).toBeLessThanOrEqual(BALANCE_SKILL_SPEEDUP_MEAN[1]);
  });
});
