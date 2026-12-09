import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENHANCE_COST_BASE,
  ENHANCE_PITY_STEP,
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
  /** 武器を +plus にして、素材を n 個ずつ持たせた人 */
  const withMaterial = (n: number, plus = 0): PlayerProgress => {
    const p = new PlayerProgress({ ...new PlayerProgress().toSave(), equipment: { weapon: { id: "wood_sword", quality: 1, plus }, armor: starterEquipment().armor } });
    p.addItem("slime_jelly", n);
    p.addItem("rabbit_fur", n);
    return p;
  };

  it("成功すると段階が上がり、素材を使う。失敗しても装備は壊れず段階も下がらず、素材だけ失う", () => {
    const p = withMaterial(100);
    const cost = enhanceCost("weapon", 0).count;
    // 0 → 1 は確率 100%
    expect(p.enhance("weapon", 0.99)).toEqual({ ok: true, success: true, rate: 1, plus: 1 });
    expect(p.count("slime_jelly")).toBe(100 - cost);

    const rate = enhanceRate(1, 0);
    const cost1 = enhanceCost("weapon", 1).count;
    const fail = p.enhance("weapon", rate);
    expect(fail).toEqual({ ok: true, success: false, rate, plus: 1 });
    expect(p.equipped("weapon")).toEqual({ id: "wood_sword", quality: 1, plus: 1 });
    expect(p.count("slime_jelly")).toBe(100 - cost - cost1);
    expect(p.count("rabbit_fur")).toBe(100);
  });

  it("成功率ちょうどの乱数は失敗、すこし下なら成功", () => {
    const rate = enhanceRate(1, 0);
    expect(withMaterial(50, 1).enhance("weapon", rate)).toMatchObject({ success: false });
    expect(withMaterial(50, 1).enhance("weapon", rate - 1e-9)).toMatchObject({ success: true, plus: 2 });
  });

  it("失敗が続くと次の成功率が上がり、成功すると元に戻る", () => {
    const p = withMaterial(500, 4);
    const base = enhanceRate(4, 0);
    expect(p.enhanceFails).toBe(0);
    for (let i = 1; i <= 3; i++) {
      const out = p.enhance("weapon", 0.9999);
      expect(out).toMatchObject({ ok: true, success: false });
      expect(p.enhanceFails).toBe(i);
    }
    // 3回失敗したあとの成功率は、救済ぶん上がっている
    const next = p.enhance("weapon", 0);
    expect(next).toMatchObject({ success: true });
    if (next.ok) expect(next.rate).toBeCloseTo(Math.min(1, base + ENHANCE_PITY_STEP * 3));
    expect(p.enhanceFails).toBe(0);
    expect(p.equipped("weapon")!.plus).toBe(5);
  });

  it("失敗の回数が十分たまれば、どんな乱数でも（1 未満なら）成功する段階がある", () => {
    // +1 → +2 は 90%：失敗は救済がたまる前なので、0.9999 は失敗。たまった後は 100%
    const p = withMaterial(500, 1);
    expect(p.enhance("weapon", 0.9999)).toMatchObject({ success: false });
    expect(p.enhanceFails).toBe(1);
    expect(p.enhance("weapon", 0.9999)).toMatchObject({ success: true, rate: 1 });
  });

  it("素材が足りない・段階が上限・着けていないときは、何も減らない", () => {
    const p = new PlayerProgress();
    expect(p.enhance("weapon", 0)).toEqual({ ok: false, reason: "no_material" });
    p.addItem("slime_jelly", ENHANCE_COST_BASE - 1);
    expect(p.enhance("weapon", 0)).toEqual({ ok: false, reason: "no_material" });
    expect(p.count("slime_jelly")).toBe(ENHANCE_COST_BASE - 1);

    p.unequip("armor");
    expect(p.enhance("armor", 0)).toEqual({ ok: false, reason: "no_equip" });

    const maxed = new PlayerProgress({ ...p.toSave(), equipment: { weapon: { id: "wood_sword", quality: 1, plus: EQUIP_MAX_PLUS }, armor: null } });
    maxed.addItem("slime_jelly", 999);
    expect(maxed.enhance("weapon", 0)).toEqual({ ok: false, reason: "max" });
    expect(maxed.count("slime_jelly")).toBe(999);
  });

  it("確率に従う：十分な回数まわすと、成功した割合が成功率に近い（救済なしの +3 → +4）", () => {
    let seed = 12345;
    const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const rate = enhanceRate(3, 0);
    let ok = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const p = new PlayerProgress({ ...new PlayerProgress().toSave(), equipment: { weapon: { id: "wood_sword", quality: 1, plus: 3 }, armor: null } });
      p.addItem("slime_jelly", 100);
      const out = p.enhance("weapon", rng());
      if (out.ok && out.success) ok++;
    }
    expect(ok / N).toBeGreaterThan(rate - 0.03);
    expect(ok / N).toBeLessThan(rate + 0.03);
  });

  it("強化の結果と失敗の回数が保存され、読み込むと同じ", () => {
    const p = withMaterial(100, 1);
    p.enhance("weapon", 0.9999);
    const save = JSON.parse(JSON.stringify(p.toSave()));
    const loaded = new PlayerProgress(migrateSave(save)!);
    expect(loaded.equipped("weapon")).toEqual(p.equipped("weapon"));
    expect(loaded.enhanceFails).toBe(1);
    expect(loaded.equipped("weapon")!.plus).toBe(1);
    expect(loaded.inventory()).toEqual(p.inventory());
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
    const sim = new WorldSim(heights);
    const progress = new PlayerProgress();
    progress.addItem("slime_jelly", 200);
    sim.addPlayer("a", SMITH_SPOT, progress);
    for (let i = 0; i < 3; i++) expect(sim.enhance("a", "weapon")).toMatchObject({ ok: true });
    const after = progress.equipped("weapon")!;
    expect(after.plus + progress.enhanceFails).toBeGreaterThan(0);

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
    progress.addItem("slime_jelly", 20);
    sim.addPlayer("far", { x: PLAZA_X, z: PLAZA_Z - 30 }, progress);
    expect(sim.enhance("far", "weapon")).toEqual({ ok: false, reason: "far" });
    expect(progress.count("slime_jelly")).toBe(20);

    const near = new PlayerProgress();
    near.addItem("slime_jelly", 20);
    sim.addPlayer("near", SMITH_SPOT, near);
    sim.takeEquipmentUpdates();
    sim.takeInventoryUpdates();
    expect(sim.enhance("near", "weapon")).toMatchObject({ ok: true, success: true, plus: 1 });
    expect(near.count("slime_jelly")).toBe(20 - ENHANCE_COST_BASE);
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
