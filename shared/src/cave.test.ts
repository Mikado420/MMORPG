import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CAVE_BOSS_EXIT_X,
  CAVE_BOSS_EXIT_Z,
  CAVE_CAMPS,
  CAVE_CHEST_LOOT,
  CAVE_CHEST_X,
  CAVE_CHEST_Z,
  CAVE_ENTRANCE_X,
  CAVE_ENTRANCE_Z,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_MAX_PLAYERS,
  CAVE_RECIPE_BOOKS,
  CAVE_RETURN_X,
  CAVE_RETURN_Z,
  CAVE_START_X,
  CAVE_START_Z,
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  RECIPE_DEFS,
  caveScale,
  expandCamps,
  hillsWeight,
  isCaveId,
  isCaveWalkable,
  isItemId,
  isWalkable,
} from "./index.js";

describe("人数による洞窟の敵の強さ", () => {
  it("1人で 1 倍。人数が増えるほど HP と攻撃力が上がり、上限の人数より多くても増えない", () => {
    expect(caveScale(1)).toEqual({ hp: 1, attack: 1 });
    expect(caveScale(0)).toEqual({ hp: 1, attack: 1 });
    let prev = caveScale(1);
    for (let n = 2; n <= CAVE_MAX_PLAYERS; n++) {
      const s = caveScale(n);
      expect(s.hp).toBeGreaterThan(prev.hp);
      expect(s.attack).toBeGreaterThan(prev.attack);
      prev = s;
    }
    expect(caveScale(CAVE_MAX_PLAYERS + 3)).toEqual(caveScale(CAVE_MAX_PLAYERS));
    // HP の伸びは人数ほどではない（1人あたりの手間は減る）
    expect(caveScale(2).hp).toBeLessThan(2);
  });
});

describe("洞窟の地図", () => {
  it("入口・出口・宝箱・帰り道の光と、すべての敵の出現位置に立てる", () => {
    for (const [x, z] of [
      [CAVE_START_X, CAVE_START_Z],
      [CAVE_EXIT_X, CAVE_EXIT_Z],
      [CAVE_CHEST_X, CAVE_CHEST_Z],
      [CAVE_BOSS_EXIT_X, CAVE_BOSS_EXIT_Z],
    ] as const) {
      expect(isCaveWalkable(x, z), `${x},${z}`).toBe(true);
    }
    for (const s of expandCamps(CAVE_CAMPS)) expect(isCaveWalkable(s.x, s.z), s.id).toBe(true);
    expect(isCaveWalkable(100, 100)).toBe(false);
    expect(isCaveWalkable(15, 15)).toBe(false);
  });

  it("入口から最奥の宝箱まで、歩いてつながっている", () => {
    // 0.5m ごとのマスで、入口から歩ける所を広げていく
    const step = 0.5;
    const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const seen = new Set<string>([key(CAVE_START_X, CAVE_START_Z)]);
    const queue: Array<[number, number]> = [[CAVE_START_X, CAVE_START_Z]];
    while (queue.length > 0) {
      const [x, z] = queue.pop()!;
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
        const nx = x + dx;
        const nz = z + dz;
        if (!isCaveWalkable(nx, nz) || seen.has(key(nx, nz))) continue;
        seen.add(key(nx, nz));
        queue.push([nx, nz]);
      }
    }
    expect(seen.has(key(CAVE_CHEST_X, CAVE_CHEST_Z))).toBe(true);
  });

  it("弓兵・呪術師・ゴブリンロードがいて、ゴブリンロードは最奥に1体だけ", () => {
    const spawns = expandCamps(CAVE_CAMPS);
    expect(new Set(spawns.map((s) => s.id)).size).toBe(spawns.length);
    for (const kind of ["goblin", "goblin_archer", "goblin_shaman"] as const) {
      expect(spawns.some((s) => s.kind === kind), kind).toBe(true);
    }
    const chiefs = spawns.filter((s) => s.kind === "goblin_chief");
    expect(chiefs).toHaveLength(1);
    expect(Math.hypot(chiefs[0]!.x - CAVE_CHEST_X, chiefs[0]!.z - CAVE_CHEST_Z)).toBeLessThan(15);
    // 同じ広間の敵は同じ群れ（1体が気づくと広間の全員が来る）
    const hall2 = spawns.filter((s) => s.z > 50 && s.z < 65);
    expect(new Set(hall2.map((s) => s.camp)).size).toBe(1);
    expect(ENEMY_DEFS.goblin_shaman.heal).toBeDefined();
    expect(ENEMY_DEFS.goblin_archer.shot).toBeDefined();
    expect(ENEMY_DEFS.goblin_chief.summon && ENEMY_DEFS.goblin_chief.enrage).toBeTruthy();
  });
});

describe("洞窟の入口と宝箱", () => {
  const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
  const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

  it("入口と、出てきたときに立つ場所は、風車の丘の歩ける所", () => {
    expect(isWalkable(heights, CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z)).toBe(true);
    expect(isWalkable(heights, CAVE_RETURN_X, CAVE_RETURN_Z)).toBe(true);
    expect(hillsWeight(CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z)).toBeGreaterThan(0);
  });

  it("宝箱の中身は知っているアイテム。レシピ書は、最初は使えないレシピ", () => {
    for (const r of CAVE_CHEST_LOOT) expect(isItemId(r.item), r.item).toBe(true);
    for (const id of CAVE_RECIPE_BOOKS) expect(RECIPE_DEFS[id].starter, id).toBe(false);
  });

  it("洞窟の番号は UUID の形だけ受け付ける", () => {
    expect(isCaveId("0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d")).toBe(true);
    for (const bad of ["", "abc", null, 5, "0B9A7C1E-2F3D-4A5B-8C6D-7E8F9A0B1C2D", "../world"]) expect(isCaveId(bad)).toBe(false);
  });
});
