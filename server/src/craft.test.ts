import { describe, expect, it } from "vitest";
import {
  CRAFT_MAX_BATCH,
  CRAFT_QUALITY_CAP_LEVEL,
  MAX_GEAR_BAG,
  RECIPE_DEFS,
  RECIPE_IDS,
  craftExp,
  expToNext,
  migrateSave,
  newPlayerSave,
  type PlayerSave,
  type RecipeId,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";

const COPPER = RECIPE_DEFS.copper_sword;
const LEATHER = RECIPE_DEFS.leather_armor;

/** 素材を n 個ぶん持ち、生産レベルが level の人 */
function crafter(level = 1, sets = 20, edit?: (s: PlayerSave) => void): PlayerProgress {
  const save = newPlayerSave("職人");
  save.crafts.smithing = { level, exp: 0 };
  edit?.(save);
  const p = new PlayerProgress(save);
  for (const r of [COPPER, LEATHER]) for (const m of r.materials) p.addItem(m.item, m.count * sets);
  return p;
}

const PERFECT = (n: number): number[] => Array.from({ length: n }, () => 100);

describe("鍛冶で作る（PlayerProgress）", () => {
  it("作ると素材が減り、装備が袋に入り、経験値が入る", () => {
    const p = crafter(1, 1);
    expect(p.checkCraft("copper_sword", 1)).toBeNull();
    const out = p.finishCraft("copper_sword", 1, PERFECT(4));
    expect(out).toMatchObject({ ok: true, recipe: "copper_sword", count: 1, raw: 5, quality: 1, capped: true });
    // 青銅の剣のぶんだけ減る（旅人の革鎧用に持たせたぶんは残る）
    expect(p.count("crude_iron")).toBe(0);
    expect(p.count("beast_fang")).toBe(0);
    expect(p.count("slime_jelly")).toBe(2);
    expect(p.count("rabbit_fur")).toBe(8);
    const gear = p.equipmentView().gear;
    expect(gear).toEqual([{ id: "copper_sword", quality: 1, plus: 0 }]);
    expect(p.dirty).toBe(true);
  });

  it("品質は生産レベルの上限で止まる。レベルが上がると上限も上がる", () => {
    for (const [i, lv] of CRAFT_QUALITY_CAP_LEVEL.entries()) {
      const p = crafter(lv, 1);
      const out = p.finishCraft("copper_sword", 1, PERFECT(4));
      expect(out).toMatchObject({ ok: true, quality: i + 1 });
      expect(p.equipmentView().gear[0]!.quality).toBe(i + 1);
    }
  });

  it("成績が悪ければ、レベルが高くても低い品質になる", () => {
    const p = crafter(20, 1);
    expect(p.finishCraft("leather_armor", 1, [10, 0, 20])).toMatchObject({ ok: true, quality: 1, raw: 1, capped: false });
  });

  it("まとめて作ると、素材は個数ぶん減り、全部が同じ品質で袋に入り、経験値は個数ぶん入る", () => {
    const p = crafter(CRAFT_QUALITY_CAP_LEVEL[4]!, 10);
    const before = p.inventory();
    const out = p.finishCraft("copper_sword", 4, PERFECT(4));
    expect(out).toMatchObject({ ok: true, count: 4, quality: 5 });
    for (const m of COPPER.materials) {
      const had = before.find((e) => e.item === m.item)!.count;
      expect(p.count(m.item)).toBe(had - m.count * 4);
    }
    // 旅人の革鎧だけに使う素材は減らない
    expect(p.count("rabbit_fur")).toBe(before.find((e) => e.item === "rabbit_fur")!.count);
    const gear = p.equipmentView().gear;
    expect(gear).toHaveLength(4);
    expect(gear.every((g) => g.id === "copper_sword" && g.quality === 5 && g.plus === 0)).toBe(true);
    if (out.ok) expect(out.exp).toBe(craftExp(COPPER, 4, 5));
  });

  it("素材がたった1個足りないだけでも作れず、何も減らない", () => {
    const p = crafter(1, 0);
    for (const m of COPPER.materials) p.addItem(m.item, m.count * 3 - (m === COPPER.materials[0] ? 1 : 0));
    expect(p.checkCraft("copper_sword", 3)).toBe("no_material");
    const snapshot = JSON.stringify(p.toSave());
    expect(p.finishCraft("copper_sword", 3, PERFECT(4))).toEqual({ ok: false, reason: "no_material" });
    expect(JSON.stringify(p.toSave())).toBe(snapshot);
    expect(p.checkCraft("copper_sword", 2)).toBeNull();
  });

  it("数は 1〜CRAFT_MAX_BATCH の整数だけ", () => {
    const p = crafter(1, 30);
    for (const bad of [0, -1, 1.5, CRAFT_MAX_BATCH + 1, NaN, "2", null, undefined]) expect(p.checkCraft("copper_sword", bad)).toBe("bad_count");
    expect(p.checkCraft("copper_sword", CRAFT_MAX_BATCH)).toBeNull();
  });

  it("袋に入りきらない数は作れない", () => {
    const p = crafter(1, 30);
    for (let i = 0; i < MAX_GEAR_BAG - 2; i++) p.addGear({ id: "cloth_clothes", quality: 1, plus: 0 });
    expect(p.checkCraft("leather_armor", 3)).toBe("bag_full");
    expect(p.checkCraft("leather_armor", 2)).toBeNull();
  });

  it("知らないレシピ・使えないレシピ・足りないレベルは断る", () => {
    const p = crafter(1, 5);
    for (const bad of ["nothing", "toString", 5, null, undefined]) expect(p.checkCraft(bad, 1)).toBe("unknown_recipe");
    const orig = { ...COPPER };
    // レシピ書の枠：使えない（starter でない）レシピは、覚えるまで作れない
    (RECIPE_DEFS.copper_sword as { starter: boolean }).starter = false;
    try {
      expect(p.checkCraft("copper_sword", 1)).toBe("locked");
      expect(p.knownRecipes()).toEqual(RECIPE_IDS.filter((id) => RECIPE_DEFS[id].starter));
      expect(p.learnRecipe("copper_sword")).toBe(true);
      expect(p.learnRecipe("copper_sword")).toBe(false);
      expect(p.checkCraft("copper_sword", 1)).toBeNull();
      expect(p.toSave().recipes).toEqual(["copper_sword"]);
      (RECIPE_DEFS.copper_sword as { minLevel: number }).minLevel = 3;
      expect(p.checkCraft("copper_sword", 1)).toBe("level");
    } finally {
      Object.assign(RECIPE_DEFS.copper_sword, orig);
    }
    expect(p.learnRecipe("nothing")).toBe(false);
  });

  it("作るたびに生産の経験値が入り、たまるとレベルが上がる。保存して読み直しても残る", () => {
    const p = crafter(1, 10);
    let ups = 0;
    let total = 0;
    while (ups === 0) {
      const out = p.finishCraft("leather_armor", 1, PERFECT(3));
      if (!out.ok) throw new Error(out.reason);
      total += out.exp;
      ups += out.levelUps;
    }
    expect(total).toBeGreaterThanOrEqual(expToNext(1));
    expect(p.craftLevel("smithing").level).toBe(2);
    const saved = migrateSave(JSON.parse(JSON.stringify(p.toSave())))!;
    expect(saved.crafts.smithing).toEqual(p.craftLevel("smithing"));
    expect(saved.gear.length).toBeGreaterThan(0);
    expect(new PlayerProgress(saved).craftLevel("smithing")).toEqual(p.craftLevel("smithing"));
  });
});

describe("レシピの型", () => {
  it("RecipeId はレシピの一覧と合っている（上位の武器は、できあがる装備と同じ id）", () => {
    const ids: RecipeId[] = [
      "copper_sword", "leather_armor", "tusk_sword", "hide_armor", "horn_sword", "bone_armor", "guardian_staff", "stone_armor", "spore_sword", "bark_armor", "moss_hide_armor",
    ];
    for (const id of ids) expect(RECIPE_DEFS[id]).toBeDefined();
    for (const id of Object.keys(RECIPE_DEFS) as RecipeId[]) expect(RECIPE_DEFS[id].result).toBe(id);
    expect(Object.keys(RECIPE_DEFS).length).toBe(ids.length + 32);
  });
});
