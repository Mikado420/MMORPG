import { describe, expect, it } from "vitest";
import {
  JOB_DEFS,
  JOB_IDS,
  MAX_LEVEL,
  STAT_CRIT_MAX,
  STAT_EVADE_MAX,
  STAT_IDS,
  STAT_SPEED_MAX,
  allocateStats,
  emptyStats,
  jobMaxMp,
  migrateSave,
  newPlayerSave,
  playerStats,
  readStats,
  recommendedStats,
  statAttackCooldownMult,
  statCritChance,
  statEvadeChance,
  statPointsLeft,
  statPoints,
  statPowerMult,
  statResetCost,
  type StatSave,
} from "./index.js";

const stats = (s: Partial<StatSave>): StatSave => ({ ...emptyStats(), ...s });

describe("ステータスのポイント", () => {
  it("Lv2 から1レベルごとに3ポイント（Lv35 で 102）", () => {
    expect(statPoints(1)).toBe(0);
    expect(statPoints(2)).toBe(3);
    expect(statPoints(10)).toBe(27);
    expect(statPoints(MAX_LEVEL)).toBe(102);
    expect(statPoints(999)).toBe(102);
  });

  it("残りのポイントの中でだけ振れる。足りないとき・形がおかしいときは何も変えない", () => {
    const s = emptyStats();
    expect(allocateStats(3, s, { str: 4, vit: 2 })).toBeNull();
    expect(s).toEqual(stats({ str: 4, vit: 2 }));
    expect(statPointsLeft(3, s)).toBe(0);
    expect(allocateStats(3, s, { str: 1 })).toBe("points");
    expect(s).toEqual(stats({ str: 4, vit: 2 }));
    const t = emptyStats();
    expect(allocateStats(5, t, { str: 13 })).toBe("points");
    expect(allocateStats(5, t, { str: -1 })).toBe("invalid");
    expect(allocateStats(5, t, { str: 1.5 })).toBe("invalid");
    expect(allocateStats(5, t, { luck: 1 })).toBe("invalid");
    expect(allocateStats(5, t, {})).toBe("invalid");
    expect(allocateStats(5, t, "str")).toBe("invalid");
    expect(t).toEqual(emptyStats());
  });

  it("保存されていたものは、レベルのポイントを超えていたら振っていない状態で読む", () => {
    expect(readStats(5, { str: 6, dex: 6 })).toEqual(stats({ str: 6, dex: 6 }));
    expect(readStats(5, { str: 13 })).toEqual(emptyStats());
    expect(readStats(5, { str: -1 })).toEqual(emptyStats());
    expect(readStats(5, "x")).toEqual(emptyStats());
  });

  it("振り直しの値段はスキルと同じ（レベル×20G）", () => {
    expect(statResetCost(10)).toBe(200);
  });
});

describe("ステータスの効果と上限", () => {
  it("攻撃は職業の種類のステータスで上がる。魔法剣は筋力と知力の大きい方", () => {
    const s = stats({ str: 10, dex: 20, int: 30 });
    expect(statPowerMult("swordsman", s)).toBeCloseTo(1.15);
    expect(statPowerMult("thief", s)).toBeCloseTo(1.15);
    expect(statPowerMult("hunter", s)).toBeCloseTo(1.3);
    expect(statPowerMult("mage", s)).toBeCloseTo(1.45);
    expect(statPowerMult("cleric", s)).toBeCloseTo(1.45);
    expect(statPowerMult("swordsman", s, true)).toBeCloseTo(1.45);
    expect(statPowerMult("swordsman", stats({ str: 40, int: 2 }), true)).toBeCloseTo(1.6);
  });

  it("会心率・回避率・攻撃の速さは上限で止まる", () => {
    expect(statCritChance(stats({ dex: 10 }))).toBeCloseTo(0.03);
    expect(statCritChance(stats({ dex: 102 }))).toBe(STAT_CRIT_MAX);
    expect(statEvadeChance(stats({ agi: 10 }))).toBeCloseTo(0.02);
    expect(statEvadeChance(stats({ agi: 102 }))).toBe(STAT_EVADE_MAX);
    expect(statAttackCooldownMult(stats({ agi: 10 }))).toBeCloseTo(1 / 1.05);
    expect(statAttackCooldownMult(stats({ agi: 102 }))).toBeCloseTo(1 / (1 + STAT_SPEED_MAX));
  });

  it("体力で最大HPと防御、知力で最大MPが上がる", () => {
    const base = JOB_DEFS.swordsman;
    const s = stats({ vit: 20, int: 5 });
    const p = playerStats("swordsman", 1, s, { attack: 3, defense: 5 });
    expect(p.maxHp).toBe(Math.round(base.stats.maxHp * 1.3));
    expect(p.defense).toBe(Math.round((base.stats.defense + 5) * 1.2));
    expect(p.attack).toBe(base.stats.attack + 3);
    expect(jobMaxMp("swordsman", s)).toBe(base.maxMp + 10);
  });
});

describe("おすすめ振り", () => {
  it("残りのポイントを、職業の割合どおりに振る", () => {
    const add = recommendedStats("swordsman", 11, emptyStats());
    expect(add).toEqual(stats({ str: 15, vit: 12, int: 3 }));
    const mage = recommendedStats("mage", MAX_LEVEL, emptyStats());
    expect(mage.int + mage.vit).toBe(102);
    expect(mage.int).toBeGreaterThan(mage.vit * 2);
    for (const job of JOB_IDS) {
      const s = stats({ agi: 2 });
      const more = recommendedStats(job, 20, s);
      expect(STAT_IDS.reduce((t, id) => t + more[id], 0)).toBe(statPointsLeft(20, s));
      expect(allocateStats(20, s, more)).toBeNull();
      expect(statPointsLeft(20, s)).toBe(0);
    }
  });
});

describe("保存データ（ステータス）", () => {
  it("新しいキャラはどの職業も振っていない。振った記録は読み直しても同じ", () => {
    const save = newPlayerSave("a");
    for (const job of JOB_IDS) expect(save.stats[job]).toEqual(emptyStats());
    save.jobs.hunter = { level: 10, exp: 0 };
    save.stats.hunter = stats({ dex: 20, agi: 7 });
    expect(migrateSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
    // レベルに合わない振り方は、振っていない状態に戻す
    expect(migrateSave({ ...save, stats: { hunter: { dex: 99 } } })!.stats.hunter).toEqual(emptyStats());
  });
});
