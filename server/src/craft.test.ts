import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CRAFT_MAX_BATCH,
  CRAFT_QUALITY_CAP_LEVEL,
  CRAFT_SESSION_MAX_SEC,
  HEIGHTMAP_SIZE,
  MAX_GEAR_BAG,
  NPCS,
  PLAZA_X,
  PLAZA_Z,
  RECIPE_DEFS,
  RECIPE_IDS,
  craftExp,
  expToNext,
  migrateSave,
  minCraftSec,
  newPlayerSave,
  type PlayerSave,
  type RecipeId,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const smith = NPCS.find((n) => n.role === "smith")!;
const SMITH_SPOT = { x: PLAZA_X + smith.dx, z: PLAZA_Z + smith.dz + 1 };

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
    // 銅の剣のぶんだけ減る（革の防具用に持たせたぶんは残る）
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
    // 革の防具だけに使う素材は減らない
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

describe("鍛冶のミニゲーム（WorldSim：場所・時間・成績の確かめ）", () => {
  const setup = (progress = crafter(1, 10), at = SMITH_SPOT) => {
    let now = 1_000_000;
    const sim = new WorldSim(heights, { now: () => now });
    sim.addPlayer("a", at, progress);
    return { sim, progress, wait: (sec: number) => (now += sec * 1000) };
  };

  it("始める→十分な時間をかけて成績を送ると、作れる", () => {
    const { sim, progress, wait } = setup();
    expect(sim.craftStart("a", "copper_sword", 2)).toEqual({ ok: true, recipe: "copper_sword", count: 2, rings: COPPER.rings });
    // 始めただけでは素材は減らない
    expect(progress.count("crude_iron")).toBe(COPPER.materials.find((m) => m.item === "crude_iron")!.count * 10);
    const scores = PERFECT(COPPER.rings);
    wait(minCraftSec(scores) + 0.5);
    expect(sim.craftFinish("a", scores)).toMatchObject({ ok: true, count: 2, quality: 1, raw: 5 });
    expect(progress.equipmentView().gear).toHaveLength(2);
    expect(sim.takeInventoryUpdates().find(([id]) => id === "a")).toBeTruthy();
    expect(sim.takeEquipmentUpdates().find(([id]) => id === "a")).toBeTruthy();
  });

  it("短すぎる時間で送られた成績は受け付けず、何も作らない（やり直しも要る）", () => {
    const { sim, progress, wait } = setup();
    const scores = PERFECT(COPPER.rings);
    sim.craftStart("a", "copper_sword", 1);
    expect(sim.craftFinish("a", scores)).toEqual({ ok: false, reason: "too_fast" });
    expect(progress.equipmentView().gear).toHaveLength(0);
    expect(progress.craftLevel("smithing").exp).toBe(0);
    // 取り消されているので、あとから送り直しても通らない
    wait(30);
    expect(sim.craftFinish("a", scores)).toEqual({ ok: false, reason: "no_session" });
    // 最短より少し早い
    sim.craftStart("a", "copper_sword", 1);
    wait(minCraftSec(scores) - 0.05);
    expect(sim.craftFinish("a", scores)).toEqual({ ok: false, reason: "too_fast" });
    // ちょうど最短なら通る
    sim.craftStart("a", "copper_sword", 1);
    wait(minCraftSec(scores));
    expect(sim.craftFinish("a", scores)).toMatchObject({ ok: true });
  });

  it("低い点を送る人は、早く終えてもよい（早くできるのは、点が低いときだけ）", () => {
    const { sim, wait } = setup();
    sim.craftStart("a", "copper_sword", 1);
    wait(minCraftSec([0, 0, 0, 0]) + 0.01);
    expect(sim.craftFinish("a", [0, 0, 0, 0])).toMatchObject({ ok: true, quality: 1, raw: 1 });
  });

  it("ありえない成績（範囲外・小数・回数違い・数でない）は受け付けない", () => {
    const { sim, progress, wait } = setup();
    const bads: unknown[] = [
      [101, 100, 100, 100],
      [-5, 0, 0, 0],
      [50.5, 50, 50, 50],
      [100, 100, 100],
      [100, 100, 100, 100, 100],
      [NaN, 0, 0, 0],
      ["100", 100, 100, 100],
      "100,100,100,100",
      null,
      undefined,
      {},
    ];
    for (const bad of bads) {
      sim.craftStart("a", "copper_sword", 1);
      wait(30);
      expect(sim.craftFinish("a", bad)).toEqual({ ok: false, reason: "bad_scores" });
    }
    expect(progress.equipmentView().gear).toHaveLength(0);
  });

  it("始めていない・長く待ちすぎ・二度送りは受け付けない", () => {
    const { sim, wait } = setup();
    const scores = PERFECT(COPPER.rings);
    expect(sim.craftFinish("a", scores)).toEqual({ ok: false, reason: "no_session" });
    sim.craftStart("a", "copper_sword", 1);
    wait(CRAFT_SESSION_MAX_SEC + 1);
    expect(sim.craftFinish("a", scores)).toEqual({ ok: false, reason: "expired" });
    sim.craftStart("a", "copper_sword", 1);
    wait(10);
    expect(sim.craftFinish("a", scores)).toMatchObject({ ok: true });
    expect(sim.craftFinish("a", scores)).toEqual({ ok: false, reason: "no_session" });
  });

  it("始め直すと前の続きは捨てて、最新のレシピ・数で作る", () => {
    const { sim, progress, wait } = setup();
    sim.craftStart("a", "copper_sword", 3);
    sim.craftStart("a", "leather_armor", 1);
    wait(10);
    expect(sim.craftFinish("a", PERFECT(LEATHER.rings))).toMatchObject({ ok: true, recipe: "leather_armor", count: 1 });
    expect(progress.equipmentView().gear.map((g) => g.id)).toEqual(["leather_armor"]);
    // 始めようとして断られたときも、前の続きは残らない
    sim.craftStart("a", "copper_sword", 1);
    expect(sim.craftStart("a", "copper_sword", 0)).toEqual({ ok: false, reason: "bad_count" });
    wait(10);
    expect(sim.craftFinish("a", PERFECT(COPPER.rings))).toEqual({ ok: false, reason: "no_session" });
  });

  it("鍛冶屋の親方から遠いと、始められない。離れてしまったら終えられない", () => {
    const far = setup(crafter(1, 10), { x: PLAZA_X, z: PLAZA_Z - 30 });
    expect(far.sim.craftStart("a", "copper_sword", 1)).toEqual({ ok: false, reason: "far" });
    expect(far.sim.craftFinish("a", PERFECT(COPPER.rings))).toEqual({ ok: false, reason: "no_session" });
  });

  it("素材が足りない・知らないレシピは始められない（素材は減らない）", () => {
    const { sim, progress } = setup(crafter(1, 0));
    expect(sim.craftStart("a", "copper_sword", 1)).toEqual({ ok: false, reason: "no_material" });
    expect(sim.craftStart("a", "nothing", 1)).toEqual({ ok: false, reason: "unknown_recipe" });
    expect(sim.craftStart("a", "copper_sword", "x")).toEqual({ ok: false, reason: "bad_count" });
    expect(progress.inventory()).toEqual([]);
  });

  it("始めたあと素材を使い切ると、終えるときに素材不足で作れない", () => {
    const { sim, progress, wait } = setup(crafter(1, 1));
    sim.craftStart("a", "copper_sword", 1);
    // 始めたあとに、ほかのことで素材を使ってしまったことにする
    (progress as unknown as { items: Map<string, number> }).items.set("crude_iron", 0);
    wait(10);
    expect(sim.craftFinish("a", PERFECT(COPPER.rings))).toEqual({ ok: false, reason: "no_material" });
  });

  it("入っていない人・退室した人には何も返さない", () => {
    const { sim } = setup();
    expect(sim.craftStart("nobody", "copper_sword", 1)).toBeNull();
    expect(sim.craftFinish("nobody", [])).toBeNull();
    sim.craftStart("a", "copper_sword", 1);
    sim.removePlayer("a");
    expect(sim.craftFinish("a", PERFECT(4))).toBeNull();
  });

  it("作った装備をそのまま着けられる", () => {
    const { sim, progress, wait } = setup();
    sim.craftStart("a", "copper_sword", 1);
    wait(10);
    sim.craftFinish("a", PERFECT(COPPER.rings));
    sim.equip("a", 0);
    expect(progress.equipped("weapon")).toEqual({ id: "copper_sword", quality: 1, plus: 0 });
    expect(progress.equipBonus().attack).toBeGreaterThan(6);
  });
});

describe("レシピの型", () => {
  it("RecipeId はレシピの一覧と合っている", () => {
    const ids: RecipeId[] = ["copper_sword", "leather_armor", "tusk_sword", "hide_armor", "horn_sword", "bone_armor"];
    expect(Object.keys(RECIPE_DEFS).sort()).toEqual(ids.sort());
  });
});
