import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CRAFT_SESSION_MAX_SEC,
  HEIGHTMAP_SIZE,
  NPCS,
  PLAZA_X,
  PLAZA_Z,
  RECIPE_DEFS,
  minCraftSec,
  newPlayerSave,
  type PlayerSave,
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
