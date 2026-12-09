import { describe, expect, it } from "vitest";
import { JOB_DEFS, JOB_IDS, MAX_LEVEL, expToNext, gainExp, jobStats, levelHpScale } from "./index.js";
import { SANCTUARY_ENEMY_DEFS } from "./sanctuaryEnemies.js";

describe("レベルと経験値", () => {
  it("必要な経験値は、レベルが上がるほど増える", () => {
    for (let lv = 1; lv < MAX_LEVEL - 1; lv++) expect(expToNext(lv + 1)).toBeGreaterThan(expToNext(lv));
    expect(expToNext(MAX_LEVEL)).toBe(0);
  });

  it("たまったらレベルが上がり、あまりは次に持ち越す", () => {
    const s = { level: 1, exp: 0 };
    expect(gainExp(s, expToNext(1) - 1)).toBe(0);
    expect(s).toEqual({ level: 1, exp: expToNext(1) - 1 });
    expect(gainExp(s, 3)).toBe(1);
    expect(s).toEqual({ level: 2, exp: 2 });
  });

  it("一度にたくさん入ると、何段も上がる。上限より上には上がらない", () => {
    const s = { level: 1, exp: 0 };
    expect(gainExp(s, expToNext(1) + expToNext(2))).toBe(2);
    expect(s.level).toBe(3);
    gainExp(s, 1e9);
    expect(s).toEqual({ level: MAX_LEVEL, exp: 0 });
  });

  it("最大レベルは35。Lv20 で止まっていた人も、経験値をためて Lv21 に上がれる", () => {
    expect(MAX_LEVEL).toBe(35);
    const s = { level: 20, exp: 0 };
    expect(gainExp(s, expToNext(20))).toBe(1);
    expect(s).toEqual({ level: 21, exp: 0 });
  });

  it("聖域の敵（Lv35）を数体倒せば、Lv34 から Lv35 に届く", () => {
    const per = SANCTUARY_ENEMY_DEFS.moss_guardian.exp + SANCTUARY_ENEMY_DEFS.moss_guardian.expPerLevel * 34;
    expect(expToNext(MAX_LEVEL - 1) / per).toBeLessThanOrEqual(6);
  });
});

describe("レベルでの成長", () => {
  it("最大HPだけがレベルで少し伸びる（Lv35 で約1.2倍）。攻撃・防御はレベルでは伸びない", () => {
    expect(levelHpScale(1)).toBe(1);
    expect(levelHpScale(MAX_LEVEL)).toBeCloseTo(1.2, 5);
    for (const job of JOB_IDS) {
      const base = JOB_DEFS[job].stats;
      expect(jobStats(job)).toEqual(base);
      const top = jobStats(job, MAX_LEVEL);
      expect(top.maxHp).toBe(Math.round(base.maxHp * 1.2));
      expect(top.attack).toBe(base.attack);
      expect(top.defense).toBe(base.defense);
      expect(jobStats(job, 20).maxHp).toBeGreaterThan(base.maxHp);
      expect(jobStats(job, 20).maxHp).toBeLessThan(top.maxHp);
    }
  });
});
