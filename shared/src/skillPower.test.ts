import { describe, expect, it } from "vitest";
import { ATTACK_SKILL_POWERS, BASIC_ATTACK_POWER, BIG_SKILL_RATIO, SKILL_POWER_RANGE, isBigSkillPower } from "./skillPower.js";

const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo - 1e-9 && v <= hi + 1e-9;

describe("攻撃スキルの威力の目安（通常攻撃1回の何倍か）", () => {
  it.each(ATTACK_SKILL_POWERS.map((s) => [`${s.job}:${s.id}`, s] as const))("%s は目安の範囲にある", (_name, s) => {
    const base = BASIC_ATTACK_POWER[s.job];
    const ratios = s.powers.map((p) => p / base);
    if (s.kind === "charge") {
      expect(inRange(ratios[0]!, SKILL_POWER_RANGE.charge), `最初の段階 ${ratios[0]}`).toBe(true);
      expect(inRange(ratios[ratios.length - 1]!, SKILL_POWER_RANGE.big), `最後の段階 ${ratios[ratios.length - 1]}`).toBe(true);
      for (let i = 1; i < ratios.length; i++) expect(ratios[i]!).toBeGreaterThan(ratios[i - 1]!);
    } else {
      expect(inRange(ratios[0]!, SKILL_POWER_RANGE[s.kind]), `${s.kind} ${ratios[0]}`).toBe(true);
    }
  });

  it("6職業すべてに攻撃スキルがある", () => {
    const jobs = new Set(ATTACK_SKILL_POWERS.map((s) => s.job));
    expect([...jobs].sort()).toEqual(Object.keys(BASIC_ATTACK_POWER).sort());
  });

  it("溜める攻撃の最後の段階だけが大技になる", () => {
    for (const s of ATTACK_SKILL_POWERS.filter((x) => x.kind === "charge")) {
      const bigs = s.powers.filter((p) => isBigSkillPower(s.job, p));
      expect(bigs, `${s.job}:${s.id}`).toEqual([s.powers[s.powers.length - 1]]);
    }
    expect(BIG_SKILL_RATIO).toBe(6);
  });
});
