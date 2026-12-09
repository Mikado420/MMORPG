import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ANCIENT_TREE_X,
  ANCIENT_TREE_Z,
  DUNGEON_ENTRANCES,
  DUNGEON_IDS,
  DUNGEON_LAYOUTS,
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  RECIPE_DEFS,
  ROOT_HALLS,
  ROOT_MAP,
  caveIdFor,
  dungeonOfCaveId,
  expandCamps,
  isCaveId,
  isDungeonId,
  isItemId,
  isWalkable,
  mapWalkable,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const d3 = DUNGEON_LAYOUTS.d3;
const walk = (x: number, z: number) => mapWalkable(ROOT_MAP, x, z);

/** 入口から歩いて行ける所（0.5m ごとのマス） */
function reachable(): (x: number, z: number) => boolean {
  const step = 0.5;
  const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const seen = new Set<string>([key(d3.start.x, d3.start.z)]);
  const queue: Array<[number, number]> = [[d3.start.x, d3.start.z]];
  while (queue.length > 0) {
    const [x, z] = queue.pop()!;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (!walk(nx, nz) || seen.has(key(nx, nz))) continue;
      seen.add(key(nx, nz));
      queue.push([nx, nz]);
    }
  }
  return (x, z) => seen.has(key(x, z));
}

describe("古樹の根の迷宮の入口", () => {
  it("古樹の根元にあり、入口と、出てきたときに立つ場所は歩ける所", () => {
    const gate = DUNGEON_ENTRANCES.d3;
    expect(Math.hypot(gate.x - ANCIENT_TREE_X, gate.z - ANCIENT_TREE_Z)).toBeLessThan(25);
    expect(isWalkable(heights, gate.x, gate.z)).toBe(true);
    expect(isWalkable(heights, gate.returnX, gate.returnZ)).toBe(true);
    expect(Math.hypot(gate.returnX - gate.x, gate.returnZ - gate.z)).toBeLessThan(gate.enterRange + 2);
  });

  it("D3 の洞窟の番号には「d3-」が付き、D1・D2 と見分けられる", () => {
    const uuid = "0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d";
    expect(caveIdFor("d3", uuid)).toBe(`d3-${uuid}`);
    expect(isCaveId(`d3-${uuid}`)).toBe(true);
    expect(dungeonOfCaveId(`d3-${uuid}`)).toBe("d3");
    expect(dungeonOfCaveId(`d2-${uuid}`)).toBe("d2");
    expect(dungeonOfCaveId(uuid)).toBe("d1");
    expect(DUNGEON_IDS.every(isDungeonId)).toBe(true);
    expect(isDungeonId("d5")).toBe(true);
    expect(isDungeonId("d6")).toBe(false);
  });
});

describe("古樹の根の迷宮の地図", () => {
  it("入口・出口・宝箱・帰り道の光と、すべての敵は歩ける所にある", () => {
    for (const p of [d3.start, d3.exit, d3.chest, d3.bossExit]) expect(walk(p.x, p.z), JSON.stringify(p)).toBe(true);
    for (const s of expandCamps(d3.camps)) expect(walk(s.x, s.z), s.id).toBe(true);
  });

  it("入口から、すべての広間（行き止まりも）と最奥の宝箱まで歩いて行ける", () => {
    const can = reachable();
    for (const h of ROOT_HALLS) expect(can(h.x, h.z), JSON.stringify(h)).toBe(true);
    expect(can(d3.chest.x, d3.chest.z)).toBe(true);
  });

  it("入り組んでいる：3つ以上の道が分かれる広間と、行き止まりの広間がある", () => {
    // 広間ごとに、つながっている通路の数を数える
    const degree = ROOT_HALLS.map((h) =>
      ROOT_MAP.corridors.filter((c) => [[c.ax, c.az], [c.bx, c.bz]].some(([x, z]) => Math.hypot(x! - h.x, z! - h.z) <= h.r)).length,
    );
    expect(degree.filter((n) => n >= 3).length).toBeGreaterThanOrEqual(3);
    expect(degree.filter((n) => n === 1).length).toBeGreaterThanOrEqual(3);
  });

  it("マッシドとトレントがいて、マッシドキングは最奥に1体だけ", () => {
    const spawns = expandCamps(d3.camps);
    expect(spawns.some((s) => s.kind === "poison_shroom")).toBe(true);
    expect(spawns.some((s) => s.kind === "treant")).toBe(true);
    const bosses = spawns.filter((s) => ENEMY_DEFS[s.kind].boss);
    expect(bosses.map((s) => s.kind)).toEqual(["mushroom_king"]);
    expect(Math.hypot(bosses[0]!.x - d3.chest.x, bosses[0]!.z - d3.chest.z)).toBeLessThan(15);
  });

  it("宝箱の中身は知っているアイテム。レシピ書は、最初は使えないレシピ", () => {
    for (const r of d3.chestLoot) expect(isItemId(r.item), r.item).toBe(true);
    expect(d3.recipeBooks.length).toBeGreaterThan(0);
    for (const id of d3.recipeBooks) expect(RECIPE_DEFS[id].starter, id).toBe(false);
  });
});

describe("マッシドキング", () => {
  const king = ENEMY_DEFS.mushroom_king;

  it("分身を呼び、胞子を撒く。分身は中ボスではなく、倒れると胞子を撒き、経験値もアイテムもない", () => {
    expect(king.boss).toBe(true);
    expect(king.summon?.kind).toBe("king_clone");
    expect(king.traps?.spores).toBeGreaterThan(0);
    const clone = ENEMY_DEFS.king_clone;
    expect(clone.boss).toBeFalsy();
    expect(clone.spores).toBeDefined();
    expect(clone.exp).toBe(0);
    expect(clone.drops).toEqual([]);
  });
});
