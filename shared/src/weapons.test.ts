import { describe, expect, it } from "vitest";
import {
  CAVE_RECIPE_BOOKS,
  GORGE_ENEMY_DEFS,
  EQUIP_DEFS,
  GUARDIAN_RECIPE_BOOKS,
  JOB_IDS,
  RECIPE_DEFS,
  ROOT_RECIPE_BOOKS,
  STARTER_WEAPON,
  WEAPON_LINES,
  isRecipeForJob,
  weaponTier,
} from "./index.js";

describe("上位の武器", () => {
  it("全職業に同じ数の段階があり、段階が上がるほど強く、その職業の武器になる", () => {
    for (const job of JOB_IDS) {
      const line = WEAPON_LINES[job];
      expect(line.length, job).toBe(7);
      expect(line[0]).toBe(STARTER_WEAPON[job]);
      line.forEach((id, i) => {
        expect(EQUIP_DEFS[id].job, id).toBe(job);
        expect(EQUIP_DEFS[id].slot).toBe("weapon");
        if (i > 0) expect(EQUIP_DEFS[id].attack, id).toBeGreaterThan(EQUIP_DEFS[line[i - 1]!].attack);
      });
    }
  });

  it("各段階の攻撃は、職業のあいだで2倍以内。守護角の武器は、剣士の深緑の剣より少し強い", () => {
    for (let i = 0; i < 7; i++) {
      const attacks = JOB_IDS.filter((j) => j !== "cleric").map((j) => EQUIP_DEFS[WEAPON_LINES[j][i]!].attack);
      expect(Math.max(...attacks) / Math.min(...attacks), `段階${i}`).toBeLessThanOrEqual(2);
    }
    expect(EQUIP_DEFS.warden_sword.attack).toBeGreaterThan(EQUIP_DEFS.spore_sword.attack);
    expect(EQUIP_DEFS.warden_sword.attack).toBeLessThanOrEqual(EQUIP_DEFS.spore_sword.attack * 1.3);
  });

  it("武器にレシピがあり、素材・生産レベル・手に入れ方は剣士の同じ段階と同じ（剣士の同じ段階がないものは除く）", () => {
    const stages = ["copper", "tusk", "horn", "spore", "mist", "warden"];
    for (const job of JOB_IDS) {
      WEAPON_LINES[job].slice(1).forEach((id, i) => {
        const def = RECIPE_DEFS[id as keyof typeof RECIPE_DEFS];
        const sword = RECIPE_DEFS[WEAPON_LINES.swordsman[i + 1] as keyof typeof RECIPE_DEFS];
        expect(def, id).toBeDefined();
        expect(def.result).toBe(id);
        expect(def.starter, id).toBe(sword.starter);
        expect(def.minLevel, id).toBe(sword.minLevel);
        if (stages[i] === "mist") expect(def.materials.some((m) => m.item === "mist_feather"), id).toBe(true);
        else if (stages[i] !== "horn" || job !== "mage") expect(def.materials, id).toEqual(sword.materials);
      });
    }
  });

  it("レシピ書は、段階に合うダンジョンの宝箱に入っている", () => {
    for (const job of JOB_IDS) {
      const [, , , horn, spore, , warden] = WEAPON_LINES[job] as readonly string[];
      expect(CAVE_RECIPE_BOOKS.some((r) => r === horn) || job === "mage").toBe(true);
      expect(ROOT_RECIPE_BOOKS as readonly string[]).toContain(spore);
      expect(GUARDIAN_RECIPE_BOOKS as readonly string[]).toContain(warden);
    }
  });

  it("武器の段階が分かり、自分の職業の武器のレシピを見分けられる", () => {
    expect(weaponTier("wood_sword")).toBe(0);
    expect(weaponTier("guardian_staff")).toBe(3);
    expect(weaponTier("warden_bow")).toBe(6);
    expect(weaponTier("cloth_clothes")).toBe(0);
    expect(isRecipeForJob("copper_bow", "hunter")).toBe(true);
    expect(isRecipeForJob("copper_bow", "thief")).toBe(false);
    expect(isRecipeForJob("hide_armor", "thief")).toBe(true);
  });

  it("霧の渓谷の段階：深緑と守護角の真ん中の強さで、ミストドラゴンがレシピ書を落とす", () => {
    for (const job of JOB_IDS) {
      const [, , , , spore, mist, warden] = WEAPON_LINES[job] as readonly string[];
      const a = (id: string) => EQUIP_DEFS[id as keyof typeof EQUIP_DEFS].attack;
      expect(Math.abs(a(mist!) - (a(spore!) + a(warden!)) / 2), job).toBeLessThanOrEqual(0.5);
      expect(RECIPE_DEFS[mist as keyof typeof RECIPE_DEFS].minLevel).toBeGreaterThan(RECIPE_DEFS[spore as keyof typeof RECIPE_DEFS].minLevel);
      expect(RECIPE_DEFS[mist as keyof typeof RECIPE_DEFS].minLevel).toBeLessThan(RECIPE_DEFS[warden as keyof typeof RECIPE_DEFS].minLevel);
      const rules = GORGE_ENEMY_DEFS.mist_lord.recipeDrops!;
      expect(rules[0]!.chance).toBe(1);
      expect(rules[0]!.books.filter((b) => isRecipeForJob(b, job))).toEqual([mist]);
    }
    expect(EQUIP_DEFS.mist_sword.name).toBe("霧鋼の剣");
    expect(EQUIP_DEFS.mist_staff.name).toBe("霧晶の杖");
    expect(EQUIP_DEFS.mist_lyre.name).toBe("霧晶の竪琴");
    expect(EQUIP_DEFS.lizard_armor.defense).toBe(30);
    expect(GORGE_ENEMY_DEFS.mist_lord.recipeDrops!.some((r) => r.books.includes("lizard_armor"))).toBe(true);
  });
});
