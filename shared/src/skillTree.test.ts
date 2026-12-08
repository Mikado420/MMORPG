import { describe, expect, it } from "vitest";
import {
  MAX_LEVEL,
  SKILL_ACTIVE_MAX_LEVEL,
  SKILL_PASSIVE_MAX_LEVEL,
  SKILL_SLOT_COUNT,
  SKILL_TREES,
  SAVE_VERSION,
  JOB_IDS,
  attackPowerScale,
  emptyJobSkills,
  migrateSave,
  newPlayerSave,
  raiseSkill,
  readJobSkills,
  setSkillSlot,
  skillPointsLeft,
  skillPointsTotal,
  skillResetCost,
  slotSkill,
  withPassives,
} from "./index.js";

describe("スキルツリー", () => {
  it("ポイントは Lv2 から1ずつ（Lv1 で0、Lv35 で34）", () => {
    expect(skillPointsTotal(1)).toBe(0);
    expect(skillPointsTotal(2)).toBe(1);
    expect(skillPointsTotal(MAX_LEVEL)).toBe(34);
  });

  it("剣士は Lv28 までの11スキル。前提はツリーで前にある", () => {
    const tree = SKILL_TREES.swordsman;
    expect(tree.length).toBe(11);
    for (const job of JOB_IDS) {
      const seen = new Set<string>();
      for (const n of SKILL_TREES[job]) {
        for (const r of n.requires) expect(seen.has(r.id)).toBe(true);
        expect(n.unlockLevel).toBeLessThanOrEqual(28);
        seen.add(n.id);
      }
    }
  });

  it("解放レベルと前提を守る", () => {
    const s = emptyJobSkills();
    // 踏み込み斬りは Lv3 から、斬り払い Lv2 が前提
    expect(raiseSkill("swordsman", 2, s, "thrust")).toBe("level");
    expect(raiseSkill("swordsman", 10, s, "thrust")).toBe("requires");
    expect(raiseSkill("swordsman", 10, s, "slash")).toBeNull();
    expect(raiseSkill("swordsman", 10, s, "thrust")).toBe("requires");
    expect(raiseSkill("swordsman", 10, s, "slash")).toBeNull();
    expect(raiseSkill("swordsman", 10, s, "thrust")).toBeNull();
    // 鉄壁の体は Lv12 から、挑発の構えが前提
    expect(raiseSkill("swordsman", 10, s, "iron_body")).toBe("level");
    expect(raiseSkill("swordsman", 10, s, "provoke")).toBeNull();
    expect(raiseSkill("swordsman", 10, s, "nothing")).toBe("unknown");
  });

  it("ポイントが足りないと上げられない。上限で止まる", () => {
    const s = emptyJobSkills();
    expect(raiseSkill("swordsman", 1, s, "slash")).toBe("points");
    expect(raiseSkill("swordsman", 2, s, "slash")).toBeNull();
    expect(raiseSkill("swordsman", 2, s, "slash")).toBe("points");
    expect(skillPointsLeft(2, s)).toBe(0);
    for (let i = 0; i < 10; i++) raiseSkill("swordsman", MAX_LEVEL, s, "slash");
    expect(s.levels.slash).toBe(SKILL_ACTIVE_MAX_LEVEL);
    expect(raiseSkill("swordsman", MAX_LEVEL, s, "slash")).toBe("max");
    for (let i = 0; i < 10; i++) raiseSkill("swordsman", MAX_LEVEL, s, "sword_mastery");
    expect(s.levels.sword_mastery).toBe(SKILL_PASSIVE_MAX_LEVEL);
  });

  it("覚えたアクティブは空いた枠に入り、枠どうしで入れ替えられる。パッシブは枠に入らない", () => {
    const s = emptyJobSkills();
    raiseSkill("swordsman", 10, s, "slash");
    raiseSkill("swordsman", 10, s, "slash");
    raiseSkill("swordsman", 10, s, "thrust");
    raiseSkill("swordsman", 10, s, "sword_mastery");
    expect(s.slots).toEqual(["slash", "thrust", null, null]);
    expect(setSkillSlot("swordsman", s, 3, "slash")).toBeNull();
    expect(s.slots).toEqual([null, "thrust", null, "slash"]);
    expect(setSkillSlot("swordsman", s, 1, "slash")).toBeNull();
    expect(s.slots).toEqual([null, "slash", null, "thrust"]);
    expect(setSkillSlot("swordsman", s, 0, "sword_mastery")).toBe("not_active");
    expect(setSkillSlot("swordsman", s, SKILL_SLOT_COUNT, "slash")).toBe("bad_slot");
    expect(slotSkill("swordsman", s, 1)).toEqual({ impl: 1, level: 2 });
    expect(slotSkill("swordsman", s, 0)).toBeNull();
    expect(setSkillSlot("swordsman", s, 1, null)).toBeNull();
    expect(slotSkill("swordsman", s, 1)).toBeNull();
  });

  it("パッシブは強さを上げ、通常攻撃と同じ名前のスキルは通常攻撃を強くする", () => {
    const s = emptyJobSkills();
    const base = { maxHp: 100, attack: 50, defense: 20, element: "none" as const };
    raiseSkill("swordsman", 10, s, "sword_mastery");
    expect(withPassives(base, "swordsman", s).attack).toBeGreaterThan(50);
    expect(withPassives(base, "swordsman", s).defense).toBe(20);
    const m = emptyJobSkills();
    expect(attackPowerScale("mage", m)).toBe(1);
    raiseSkill("mage", 10, m, "attack");
    raiseSkill("mage", 10, m, "attack");
    expect(attackPowerScale("mage", m)).toBeGreaterThan(1);
    expect(attackPowerScale("swordsman", m)).toBe(1);
  });

  it("振り直しの値段は レベル×20G", () => {
    expect(skillResetCost(10)).toBe(200);
  });

  it("保存データの読み取り：決まりに合わないものは全部振り直した形になる", () => {
    expect(readJobSkills("swordsman", 10, { levels: { slash: 2, thrust: 1 }, slots: ["thrust", "slash", "x", null] })).toEqual({
      levels: { slash: 2, thrust: 1 },
      slots: ["thrust", "slash", null, null],
    });
    // ポイントが足りない（レベルが下がったなど）・前提がない
    expect(readJobSkills("swordsman", 2, { levels: { slash: 2 } }).levels).toEqual({});
    expect(readJobSkills("swordsman", 10, { levels: { thrust: 1 } }).levels).toEqual({});
    expect(readJobSkills("swordsman", 10, "x")).toEqual(emptyJobSkills());
  });
});

describe("古い保存データの読み替え（スキルツリー）", () => {
  it("版6 の人は、今あった技をレベルに見合うポイントの中で覚えて、枠にセットされている", () => {
    const old = { version: 6, job: "swordsman", jobs: { swordsman: { level: 10, exp: 0 }, mage: { level: 2, exp: 0 } } };
    const save = migrateSave(old)!;
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.skills.swordsman).toEqual({ levels: { slash: 2, thrust: 1 }, slots: ["slash", "thrust", null, null] });
    expect(skillPointsLeft(10, save.skills.swordsman)).toBe(6);
    // Lv2 の魔道士は1ポイントだけ
    expect(save.skills.mage.levels).toEqual({ skill1: 1 });
    expect(save.skills.cleric).toEqual(emptyJobSkills());
    // 読み替えたものは、もう一度読んでも同じ
    expect(migrateSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });

  it("はじめての人はスキルを持たない", () => {
    expect(newPlayerSave("a").skills.swordsman).toEqual(emptyJobSkills());
  });
});
