import { describe, expect, it } from "vitest";
import {
  ENHANCE_RATES,
  EQUIP_DEFS,
  EQUIP_MAX_PLUS,
  EQUIP_SLOTS,
  STARTER_STATS,
  SWORDSMAN_STATS,
  calcDamage,
  canEquip,
  enhanceCost,
  enhanceRate,
  equipBonus,
  equipLabel,
  starterEquipment,
  totalEquipBonus,
  withEquipBonus,
} from "./index.js";

describe("装備の強さ", () => {
  it("最初の装備（★1・+0）は、定義どおりの攻撃力・防御力を足す", () => {
    const s = starterEquipment();
    expect(equipBonus(s.weapon)).toEqual({ attack: EQUIP_DEFS.wood_sword.attack, defense: 0 });
    expect(equipBonus(s.armor)).toEqual({ attack: 0, defense: EQUIP_DEFS.cloth_clothes.defense });
    expect(STARTER_STATS.attack).toBe(SWORDSMAN_STATS.attack + EQUIP_DEFS.wood_sword.attack);
    expect(STARTER_STATS.defense).toBe(SWORDSMAN_STATS.defense + EQUIP_DEFS.cloth_clothes.defense);
  });

  it("品質と強化の段階が上がると強くなる。外すと足されない", () => {
    const base = equipBonus({ id: "wood_sword", quality: 1, plus: 0 }).attack;
    expect(equipBonus({ id: "wood_sword", quality: 5, plus: 0 }).attack).toBeGreaterThan(base);
    // 元の強さが小さい装備では、1段階で四捨五入しても変わらないことがある。+10 では必ず強くなる
    let prev = equipBonus({ id: "copper_sword", quality: 1, plus: 0 }).attack;
    for (let plus = 1; plus <= EQUIP_MAX_PLUS; plus++) {
      const a = equipBonus({ id: "copper_sword", quality: 1, plus }).attack;
      expect(a).toBeGreaterThanOrEqual(prev);
      prev = a;
    }
    expect(prev).toBeGreaterThan(base);
    expect(equipBonus(null)).toEqual({ attack: 0, defense: 0 });
    expect(totalEquipBonus({ weapon: null, armor: null })).toEqual({ attack: 0, defense: 0 });
  });

  it("武器を替えると与えるダメージが、防具を替えると受けるダメージが変わる", () => {
    const target = { maxHp: 100, attack: 0, defense: 10, element: "none" as const };
    const bare = withEquipBonus(SWORDSMAN_STATS, totalEquipBonus({ weapon: null, armor: null }));
    const strong = withEquipBonus(SWORDSMAN_STATS, totalEquipBonus({ weapon: { id: "wood_sword", quality: 3, plus: 5 }, armor: null }));
    expect(calcDamage(strong.attack, "none", target)).toBeGreaterThan(calcDamage(bare.attack, "none", target));
    const enemyAttack = 30;
    const clothed = withEquipBonus(SWORDSMAN_STATS, totalEquipBonus({ weapon: null, armor: { id: "cloth_clothes", quality: 3, plus: 5 } }));
    expect(calcDamage(enemyAttack, "none", clothed)).toBeLessThan(calcDamage(enemyAttack, "none", bare));
  });

  it("着けられるのは、枠と職業が合うものだけ", () => {
    const sword = { id: "wood_sword", quality: 1, plus: 0 };
    const staff = { id: "apprentice_staff", quality: 1, plus: 0 };
    const cloth = { id: "cloth_clothes", quality: 1, plus: 0 };
    expect(canEquip("swordsman", "weapon", sword)).toBe(true);
    expect(canEquip("swordsman", "weapon", staff)).toBe(false);
    expect(canEquip("mage", "weapon", staff)).toBe(true);
    expect(canEquip("swordsman", "armor", sword)).toBe(false);
    expect(canEquip("mage", "armor", cloth)).toBe(true);
    expect(canEquip("mage", "weapon", { id: "unknown", quality: 1, plus: 0 })).toBe(false);
  });

  it("表示名に品質と段階が入る", () => {
    expect(equipLabel({ id: "wood_sword", quality: 3, plus: 2 })).toBe("樫の木剣 ★★★ +2");
    expect(equipLabel({ id: "cloth_clothes", quality: 1, plus: 0 })).toBe("旅人の服 ★");
  });
});

describe("強化の確率と費用", () => {
  it("成功率は決まった表どおりで、段階が高いほど下がる", () => {
    expect([...Array(EQUIP_MAX_PLUS).keys()].map((p) => enhanceRate(p))).toEqual([1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2]);
    expect(ENHANCE_RATES).toHaveLength(EQUIP_MAX_PLUS);
    // おかしな値でも落ちない
    expect(enhanceRate(-3)).toBe(1);
    expect(enhanceRate(99)).toBe(0.2);
  });

  it("1段階ごとに元の強さの5%上がる（+10 で1.5倍）", () => {
    expect(equipBonus({ id: "wood_sword", quality: 1, plus: 10 }).attack).toBe(Math.round(EQUIP_DEFS.wood_sword.attack * 1.5));
    expect(equipBonus({ id: "copper_sword", quality: 1, plus: 4 }).attack).toBe(Math.round(EQUIP_DEFS.copper_sword.attack * 1.2));
  });

  it("素材は段階の帯と枠で決まり、お金は次の段階 × 50", () => {
    expect(enhanceCost("weapon", 0)).toEqual({ materials: [{ item: "rusty_sword", count: 2 }], gold: 50 });
    expect(enhanceCost("weapon", 3)).toEqual({ materials: [{ item: "crystal_shard", count: 2 }], gold: 200 });
    expect(enhanceCost("weapon", 9)).toEqual({ materials: [{ item: "moss_core", count: 1 }], gold: 500 });
    expect(enhanceCost("armor", 2).materials).toEqual([{ item: "old_bone", count: 2 }, { item: "old_straw", count: 1 }]);
    expect(enhanceCost("armor", 5).materials).toEqual([{ item: "ghost_cloth", count: 1 }, { item: "cursed_cloth", count: 1 }]);
    expect(enhanceCost("armor", 6).materials).toEqual([{ item: "moss_core", count: 1 }]);
    expect(EQUIP_SLOTS).toEqual(["weapon", "armor"]);
  });
});
