import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EQUIP_DEFS,
  EQUIP_MAX_PLUS,
  HEIGHTMAP_SIZE,
  MAX_GEAR_BAG,
  PLAZA_X,
  PLAZA_Z,
  NPCS,
  SCARECROW_STATS,
  STARTER_STATS,
  SWORDSMAN_STATS,
  calcDamage,
  starterEquipment,
  enhanceCost,
  enhanceRate,
  migrateSave,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

const smith = NPCS.find((n) => n.role === "smith")!;
const SMITH_SPOT = { x: PLAZA_X + smith.dx, z: PLAZA_Z + smith.dz + 1 };

describe("装備を着ける・外す（PlayerProgress）", () => {
  it("はじめての人は、樫の木剣と旅人の服を着けている", () => {
    const p = new PlayerProgress();
    expect(p.equipped("weapon")).toEqual({ id: "wood_sword", quality: 1, plus: 0 });
    expect(p.equipped("armor")).toEqual({ id: "cloth_clothes", quality: 1, plus: 0 });
    expect(p.equipmentView().gear).toEqual([]);
  });

  it("外すと袋に入り、攻撃力・防御力が減る。着け直すと戻る", () => {
    const p = new PlayerProgress();
    const before = p.equipBonus();
    expect(p.unequip("weapon")).toBe(true);
    expect(p.equipped("weapon")).toBeNull();
    expect(p.equipBonus().attack).toBe(0);
    expect(p.equipBonus().defense).toBe(before.defense);
    expect(p.unequip("weapon")).toBe(false);
    expect(p.equip(0)).toBe(true);
    expect(p.equipBonus()).toEqual(before);
    expect(p.equipmentView().gear).toEqual([]);
  });

  it("別の装備を着けると、着けていたものと入れ替わる。職業に合わないものは着けられない", () => {
    const p = new PlayerProgress();
    p.addGear({ id: "apprentice_staff", quality: 1, plus: 0 });
    expect(p.equip(0)).toBe(false);
    p.addGear({ id: "wood_sword", quality: 4, plus: 2 });
    expect(p.equip(1)).toBe(true);
    expect(p.equipped("weapon")).toEqual({ id: "wood_sword", quality: 4, plus: 2 });
    expect(p.equipmentView().gear).toEqual([
      { id: "apprentice_staff", quality: 1, plus: 0 },
      { id: "wood_sword", quality: 1, plus: 0 },
    ]);
    expect(p.equip(5)).toBe(false);
    expect(p.equip(-1)).toBe(false);
    expect(p.equip(0.5)).toBe(false);
  });

  it("袋がいっぱいなら外せない", () => {
    const p = new PlayerProgress();
    for (let i = 0; i < MAX_GEAR_BAG; i++) expect(p.addGear({ id: "cloth_clothes", quality: 1, plus: 0 })).toBe(true);
    expect(p.addGear({ id: "cloth_clothes", quality: 1, plus: 0 })).toBe(false);
    expect(p.unequip("armor")).toBe(false);
    expect(p.equipped("armor")).not.toBeNull();
  });
});

describe("強化（PlayerProgress）", () => {
  /** 武器を +plus にして、素材とお金をたっぷり持たせた人 */
  const rich = (plus = 0, id: "wood_sword" | "cloth_clothes" = "wood_sword"): PlayerProgress => {
    const slot = id === "wood_sword" ? "weapon" : "armor";
    const eq = { weapon: null, armor: null, [slot]: { id, quality: 1, plus } };
    const p = new PlayerProgress({ ...new PlayerProgress().toSave(), equipment: eq });
    for (const it of ["rusty_sword", "crystal_shard", "moss_core", "old_bone", "old_straw", "ghost_cloth", "cursed_cloth"] as const) p.addItem(it, 50);
    p.addGold(10000);
    return p;
  };

  it("成功すると段階が上がり、素材とお金を使う。失敗しても装備は壊れず段階も下がらず、素材とお金だけ失う", () => {
    const p = rich();
    const gold0 = p.gold;
    expect(p.enhance("weapon", 0.99)).toEqual({ ok: true, success: true, rate: 1, plus: 1 });
    expect(p.count("rusty_sword")).toBe(48);
    expect(p.gold).toBe(gold0 - 50);

    const rate = enhanceRate(1);
    const fail = p.enhance("weapon", rate);
    expect(fail).toEqual({ ok: true, success: false, rate, plus: 1 });
    expect(p.equipped("weapon")).toEqual({ id: "wood_sword", quality: 1, plus: 1 });
    expect(p.count("rusty_sword")).toBe(46);
    expect(p.gold).toBe(gold0 - 50 - 100);
    expect(p.count("old_bone")).toBe(50);
  });

  it("防具は防具の素材を使う（+4 は ファントムクロスとカースドクロス）", () => {
    const p = rich(3, "cloth_clothes");
    expect(p.enhance("armor", 0)).toMatchObject({ ok: true, success: true, plus: 4 });
    expect(p.count("ghost_cloth")).toBe(49);
    expect(p.count("cursed_cloth")).toBe(49);
    expect(p.count("old_bone")).toBe(50);
  });

  it("成功率ちょうどの乱数は失敗、すこし下なら成功", () => {
    const rate = enhanceRate(1);
    expect(rich(1).enhance("weapon", rate)).toMatchObject({ success: false });
    expect(rich(1).enhance("weapon", rate - 1e-9)).toMatchObject({ success: true, plus: 2 });
  });

  it("素材が足りない・お金が足りない・段階が上限・着けていないときは、何も減らない", () => {
    const p = new PlayerProgress();
    p.addGold(1000);
    expect(p.enhance("weapon", 0)).toEqual({ ok: false, reason: "no_material" });
    p.addItem("rusty_sword", 1);
    expect(p.enhance("weapon", 0)).toEqual({ ok: false, reason: "no_material" });
    expect(p.count("rusty_sword")).toBe(1);
    expect(p.gold).toBe(1000);

    const poor = rich();
    poor.gold = 49;
    expect(poor.enhance("weapon", 0)).toEqual({ ok: false, reason: "no_gold" });
    expect(poor.count("rusty_sword")).toBe(50);
    expect(poor.gold).toBe(49);

    p.unequip("armor");
    expect(p.enhance("armor", 0)).toEqual({ ok: false, reason: "no_equip" });

    const maxed = rich(EQUIP_MAX_PLUS);
    expect(maxed.enhance("weapon", 0)).toEqual({ ok: false, reason: "max" });
    expect(maxed.count("moss_core")).toBe(50);
    expect(maxed.gold).toBe(10000);
    expect(maxed.equipped("weapon")!.plus).toBe(EQUIP_MAX_PLUS);
  });

  it("+10 まで上げても、それより上にはならない", () => {
    const p = rich();
    for (let i = 0; i < 20; i++) p.enhance("weapon", 0);
    expect(p.equipped("weapon")!.plus).toBe(EQUIP_MAX_PLUS);
  });

  it("確率に従う：十分な回数まわすと、成功した割合が成功率に近い（段階ごと）", () => {
    let seed = 12345;
    const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (const plus of [1, 3, 5, 8]) {
      const rate = enhanceRate(plus);
      let ok = 0;
      const N = 4000;
      for (let i = 0; i < N; i++) {
        const out = rich(plus).enhance("weapon", rng());
        if (out.ok && out.success) ok++;
      }
      expect(ok / N).toBeGreaterThan(rate - 0.03);
      expect(ok / N).toBeLessThan(rate + 0.03);
    }
  });

  it("強化の結果が保存され、読み込むと同じ。段階のない古い装備は +0 になる", () => {
    const p = rich(1);
    p.enhance("weapon", 0);
    const save = JSON.parse(JSON.stringify(p.toSave()));
    const loaded = new PlayerProgress(migrateSave(save)!);
    expect(loaded.equipped("weapon")).toEqual(p.equipped("weapon"));
    expect(loaded.equipped("weapon")!.plus).toBe(2);
    expect(loaded.inventory()).toEqual(p.inventory());
    expect(loaded.gold).toBe(p.gold);

    save.equipment.weapon = { id: "wood_sword", quality: 2 };
    expect(new PlayerProgress(migrateSave(save)!).equipped("weapon")).toEqual({ id: "wood_sword", quality: 2, plus: 0 });
  });
});

describe("装備でダメージが変わる（WorldSim・server の計算）", () => {
  const hitOn = (stats: { attack: number }) => calcDamage(stats.attack, "none", SCARECROW_STATS);

  function attackOnce(sim: WorldSim, id: string): number {
    sim.takeHits();
    const sc = sim.enemySnapshot().find((e) => e.kind === "scarecrow")!;
    sim.receiveInputs(id, [{ seq: 1, mx: 0, mz: 1, dodge: false, attack: true }]);
    sim.tick(50);
    return sim.takeHits().find((h) => h.targetId === sc.id)?.damage ?? 0;
  }

  it("武器を外すとダメージが減り、着け直すと戻る", () => {
    const sc = new WorldSim(heights).enemySnapshot().find((e) => e.kind === "scarecrow")!;
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: sc.x, z: sc.z - 2 });
    expect(attackOnce(sim, "a")).toBe(hitOn(STARTER_STATS));
    const full = hitOn(STARTER_STATS);

    const sim2 = new WorldSim(heights);
    sim2.addPlayer("a", { x: sc.x, z: sc.z - 2 });
    sim2.unequip("a", "weapon");
    const bare = attackOnce(sim2, "a");
    expect(bare).toBe(hitOn(SWORDSMAN_STATS));
    expect(bare).toBeLessThan(full);
    expect(full - bare).toBe(EQUIP_DEFS.wood_sword.attack);
    sim2.equip("a", 0);
    expect(sim2.progressOf("a")!.equipped("weapon")).not.toBeNull();
  });

  it("強化した武器は、与えるダメージが増える。防具を外すと受けるダメージが増える", () => {
    const sim = new WorldSim(heights, { rng: () => 0 });
    const progress = new PlayerProgress();
    progress.addItem("rusty_sword", 20);
    progress.addGold(1000);
    sim.addPlayer("a", SMITH_SPOT, progress);
    for (let i = 0; i < 3; i++) expect(sim.enhance("a", "weapon")).toMatchObject({ ok: true });
    const after = progress.equipped("weapon")!;
    expect(after.plus).toBe(3);

    const sc = sim.enemySnapshot().find((e) => e.kind === "scarecrow")!;
    // かかしの前に立たせて、攻撃力が装備を反映しているか見る
    const sim2 = new WorldSim(heights);
    const p2 = new PlayerProgress({ ...progress.toSave(), equipment: { weapon: { id: "wood_sword", quality: 5, plus: 10 }, armor: null } });
    sim2.addPlayer("a", { x: sc.x, z: sc.z - 2 }, p2);
    const strong = attackOnce(sim2, "a");
    expect(strong).toBeGreaterThan(hitOn(STARTER_STATS));
    expect(strong).toBe(hitOn({ attack: SWORDSMAN_STATS.attack + p2.equipBonus().attack }));
  });
});

describe("強化の場所と入力のチェック（WorldSim）", () => {
  it("鍛冶屋の親方から離れていると強化できない。近ければ素材が減って通知が出る", () => {
    const sim = new WorldSim(heights, { rng: () => 0 });
    const progress = new PlayerProgress();
    progress.addItem("rusty_sword", 20);
    progress.addGold(500);
    sim.addPlayer("far", { x: PLAZA_X, z: PLAZA_Z - 30 }, progress);
    expect(sim.enhance("far", "weapon")).toEqual({ ok: false, reason: "far" });
    expect(progress.count("rusty_sword")).toBe(20);

    const near = new PlayerProgress();
    near.addItem("rusty_sword", 20);
    near.addGold(500);
    sim.addPlayer("near", SMITH_SPOT, near);
    sim.takeEquipmentUpdates();
    sim.takeInventoryUpdates();
    expect(sim.enhance("near", "weapon")).toMatchObject({ ok: true, success: true, plus: 1 });
    expect(near.count("rusty_sword")).toBe(18);
    expect(near.gold).toBe(450);
    expect(sim.takeEquipmentUpdates().map(([id]) => id)).toEqual(["near"]);
    expect(sim.takeInventoryUpdates().map(([id]) => id)).toEqual(["near"]);
    expect(near.dirty).toBe(true);
  });

  it("おかしな入力は何も起こさない", () => {
    const sim = new WorldSim(heights);
    const p = new PlayerProgress();
    sim.addPlayer("a", SMITH_SPOT, p);
    expect(sim.enhance("a", "head")).toBeNull();
    expect(sim.enhance("nobody", "weapon")).toBeNull();
    sim.equip("a", "0");
    sim.equip("a", { x: 1 });
    sim.unequip("a", 3);
    expect(p.equipped("weapon")).not.toBeNull();
    expect(p.equipmentView().gear).toEqual([]);
  });

  it("倒れている間は強化できない", () => {
    const sim = new WorldSim(heights);
    const p = new PlayerProgress();
    p.addItem("slime_jelly", 10);
    sim.addPlayer("a", SMITH_SPOT, p);
    sim.setHp("a", 0);
    expect(sim.enhance("a", "weapon")).toBeNull();
    expect(p.count("slime_jelly")).toBe(10);
  });
});
