import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  FOREST_BUILDINGS,
  FOREST_NPCS,
  FOREST_VILLAGE_X,
  FOREST_VILLAGE_Z,
  HEIGHTMAP_SIZE,
  POISON_MIN_DAMAGE,
  SHOPS,
  SPAWN_X,
  SPAWN_Z,
  STELES,
  colToWorld,
  expandCamps,
  forestDensity,
  forestDepth,
  forestWeight,
  groundHeight,
  isUsableItem,
  isWalkable,
  npcSpot,
  poisonDamage,
  rowToWorld,
  shopAt,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const at = (x: number, z: number) => [x, z, groundHeight(heights, x, z)] as const;

describe("森の村", () => {
  it("村の中心と石碑は入れる場所で、石碑は村のそば", () => {
    expect(isWalkable(heights, FOREST_VILLAGE_X, FOREST_VILLAGE_Z)).toBe(true);
    expect(Math.hypot(STELES.forest.x - FOREST_VILLAGE_X, STELES.forest.z - FOREST_VILLAGE_Z)).toBeLessThan(80);
  });

  it("村の人は入れる場所に立ち、建物の中には立たない。薬草屋の前でアンチドートの店が開く", () => {
    for (const n of FOREST_NPCS) {
      const p = npcSpot(n);
      expect(isWalkable(heights, p.x, p.z), n.id).toBe(true);
      for (const bd of FOREST_BUILDINGS) {
        const inside = Math.abs(p.x - (FOREST_VILLAGE_X + bd.dx)) < bd.w / 2 + 0.5 && Math.abs(p.z - (FOREST_VILLAGE_Z + bd.dz)) < bd.d / 2 + 0.5;
        expect(inside, n.id).toBe(false);
      }
    }
    expect(new Set(FOREST_NPCS.map((n) => n.id)).size).toBe(FOREST_NPCS.length);
    const herbalist = npcSpot(FOREST_NPCS.find((n) => n.role === "herbalist")!);
    expect(shopAt(herbalist.x, herbalist.z)?.id).toBe("herbalist");
    expect(SHOPS.herbalist.stock.map((s) => s.item)).toContain("antidote");
  });

  it("村の石碑・村の中心のまわりには、襲ってくる敵が来ない", () => {
    const spots = [STELES.forest, { x: FOREST_VILLAGE_X, z: FOREST_VILLAGE_Z }];
    for (const s of expandCamps()) {
      const d = ENEMY_DEFS[s.kind];
      if (d.aggroRange <= 0) continue;
      for (const p of spots) expect(Math.hypot(s.x - p.x, s.z - p.z), s.id).toBeGreaterThan(d.leashRange + d.aggroRange + 15);
    }
  });
});

describe("古樹の森の区間", () => {
  it("王都・草原は 0、森の村と古樹のまわりは 1。北の街道を歩くと、なめらかに森へ入る", () => {
    expect(forestWeight(...at(SPAWN_X, SPAWN_Z))).toBe(0);
    expect(forestWeight(...at(-30, -570))).toBe(0);
    expect(forestWeight(...at(FOREST_VILLAGE_X, FOREST_VILLAGE_Z))).toBe(1);
    expect(forestWeight(...at(colToWorld(440), rowToWorld(118)))).toBe(1);
    let prev = 0;
    for (let z = SPAWN_Z + 110; z <= FOREST_VILLAGE_Z; z += 4) {
      const w = forestWeight(...at(0, z));
      expect(Math.abs(w - prev), `z=${z}`).toBeLessThan(0.05);
      prev = w;
    }
    expect(prev).toBe(1);
  });

  it("木は村の空き地には生えず、森の中は密集する。奥（北）ほど暗い", () => {
    expect(forestDensity(...at(FOREST_VILLAGE_X, FOREST_VILLAGE_Z))).toBe(0);
    expect(forestDensity(...at(colToWorld(420), rowToWorld(250)))).toBe(1);
    expect(forestDepth(...at(colToWorld(440), rowToWorld(140)))).toBeGreaterThan(0.9);
    expect(forestDepth(...at(colToWorld(590), rowToWorld(420)))).toBeLessThan(0.1);
  });

  it("森の敵は、どれも森の中にいる", () => {
    const forestKinds = ["forest_wolf", "poison_shroom", "treant"];
    for (const kind of forestKinds) expect(expandCamps().filter((s) => s.kind === kind).length, kind).toBeGreaterThanOrEqual(5);
    for (const s of expandCamps().filter((s) => forestKinds.includes(s.kind))) {
      expect(forestWeight(...at(s.x, s.z)), s.id).toBeGreaterThan(0.3);
    }
    expect(ENEMY_DEFS.forest_wolf.pack && (ENEMY_DEFS.forest_wolf.surround ?? 0) > 0).toBe(true);
    expect(ENEMY_DEFS.poison_shroom.spores!.radius).toBeGreaterThan(0);
    expect(ENEMY_DEFS.treant.slam!.radius).toBeGreaterThan(2);
  });
});

describe("毒と消耗品", () => {
  it("毒で減る HP は最大 HP の割合（少なくとも決まった値）", () => {
    expect(poisonDamage(10)).toBe(POISON_MIN_DAMAGE);
    expect(poisonDamage(1000)).toBe(20);
  });

  it("持ち物から使えるのはポーションとアンチドートだけ", () => {
    expect(isUsableItem("potion")).toBe(true);
    expect(isUsableItem("antidote")).toBe(true);
    expect(isUsableItem("herb")).toBe(false);
    expect(isUsableItem({})).toBe(false);
  });
});
