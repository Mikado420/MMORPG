import { describe, expect, it } from "vitest";
import {
  ENHANCE_BASE_RATES,
  ENHANCE_COST_BASE,
  ENHANCE_COST_PER_PLUS,
  ENHANCE_PITY_MAX,
  ENHANCE_PITY_STEP,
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
    let prev = base;
    for (let plus = 1; plus <= EQUIP_MAX_PLUS; plus++) {
      const a = equipBonus({ id: "wood_sword", quality: 1, plus }).attack;
      expect(a).toBeGreaterThan(prev);
      prev = a;
    }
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

describe("強化の確率", () => {
  it("段階が高いほど成功率が下がる", () => {
    for (let plus = 1; plus < EQUIP_MAX_PLUS; plus++) {
      expect(enhanceRate(plus, 0)).toBeLessThan(enhanceRate(plus - 1, 0));
    }
    expect(enhanceRate(0, 0)).toBe(1);
    expect(ENHANCE_BASE_RATES).toHaveLength(EQUIP_MAX_PLUS);
  });

  it("失敗が続くと、1回ごとに上がり、上限で止まり、1を超えない", () => {
    const plus = 5;
    const base = enhanceRate(plus, 0);
    expect(enhanceRate(plus, 1)).toBeCloseTo(base + ENHANCE_PITY_STEP);
    expect(enhanceRate(plus, 2)).toBeCloseTo(base + ENHANCE_PITY_STEP * 2);
    expect(enhanceRate(plus, 100)).toBeCloseTo(base + ENHANCE_PITY_MAX);
    expect(enhanceRate(1, 100)).toBe(1);
    // おかしな値でも落ちない
    expect(enhanceRate(-3, -2)).toBe(enhanceRate(0, 0));
    expect(enhanceRate(99, 0)).toBe(enhanceRate(EQUIP_MAX_PLUS - 1, 0));
  });

  it("素材の数は段階が上がるほど増え、枠ごとに素材が違う", () => {
    expect(enhanceCost("weapon", 0)).toEqual({ item: "slime_jelly", count: ENHANCE_COST_BASE });
    expect(enhanceCost("armor", 3)).toEqual({ item: "rabbit_fur", count: ENHANCE_COST_BASE + 3 * ENHANCE_COST_PER_PLUS });
    expect(EQUIP_SLOTS).toEqual(["weapon", "armor"]);
  });
});
