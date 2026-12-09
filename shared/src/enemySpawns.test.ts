import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  ITEM_IDS,
  SPAWN_X,
  SPAWN_Z,
  STELES,
  hillsWeight,
  enemyExp,
  enemyStats,
  expandCamps,
  inLakeWater,
  isWalkable,
  nearLakeWater,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

describe("敵の出現位置", () => {
  const spawns = expandCamps();

  it("id は重ならず、かかしは scarecrow-1", () => {
    expect(new Set(spawns.map((s) => s.id)).size).toBe(spawns.length);
    expect(spawns[0]).toMatchObject({ id: "scarecrow-1", kind: "scarecrow" });
  });

  it("草原スライムとアルミラがいる", () => {
    expect(spawns.filter((s) => s.kind === "slime").length).toBeGreaterThanOrEqual(6);
    expect(spawns.filter((s) => s.kind === "rabbit").length).toBeGreaterThanOrEqual(3);
  });

  it("風車の丘には、ハウンド・ワイルドボア・ゴブリンと、キングボアが1体いる。どれも丘の区間の中か境目にいる", () => {
    for (const kind of ["wild_dog", "boar", "goblin"] as const) {
      expect(spawns.filter((s) => s.kind === kind).length, kind).toBeGreaterThanOrEqual(3);
    }
    expect(spawns.filter((s) => s.kind === "boar_king")).toHaveLength(1);
    for (const s of spawns.filter((s) => ["boar", "goblin", "boar_king"].includes(s.kind))) {
      expect(hillsWeight(s.x, s.z), s.id).toBeGreaterThan(0.3);
    }
  });

  it("農村の石碑のまわりには、襲ってくる敵が来ない", () => {
    const farm = STELES.farm;
    for (const s of spawns) {
      const d = ENEMY_DEFS[s.kind];
      if (d.aggroRange <= 0) continue;
      expect(Math.hypot(s.x - farm.x, s.z - farm.z), s.id).toBeGreaterThan(d.leashRange + d.aggroRange + 20);
    }
  });

  it("鏡の湖には、レイクトード・アギト・水の精霊がいる。アギトは岸に近い水の中", () => {
    for (const kind of ["lake_frog", "giant_catfish", "water_spirit"] as const) {
      expect(spawns.filter((s) => s.kind === kind).length, kind).toBeGreaterThanOrEqual(3);
    }
    for (const s of spawns.filter((s) => s.kind === "giant_catfish")) {
      let near = false;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = ENEMY_DEFS.giant_catfish.aggroRange;
        if (isWalkable(heights, s.x + Math.sin(a) * r, s.z + Math.cos(a) * r)) near = true;
      }
      expect(near, s.id).toBe(true);
    }
  });

  it("群れの中の持ち場は、ばらばらの向き", () => {
    const dogs = spawns.filter((s) => s.kind === "wild_dog" && s.camp === spawns.find((x) => x.kind === "wild_dog")!.camp);
    expect(new Set(dogs.map((d) => d.slot.toFixed(2))).size).toBe(dogs.length);
  });

  it("どれも入れる場所（泳ぐ敵は湖の水の中）にあり、うろつく範囲も入れる場所が多い", () => {
    for (const s of spawns) {
      const swims = !!ENEMY_DEFS[s.kind].swims;
      const can = (x: number, z: number) => isWalkable(heights, x, z) || (swims && nearLakeWater(x, z));
      expect(swims ? inLakeWater(s.x, s.z) : isWalkable(heights, s.x, s.z), s.id).toBe(true);
      const r = ENEMY_DEFS[s.kind].wanderRadius;
      let ok = 0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (can(s.x + Math.sin(a) * r, s.z + Math.cos(a) * r)) ok++;
      }
      expect(ok, s.id).toBeGreaterThanOrEqual(6);
    }
  });

  it("襲ってくる敵は、追いかけてきても王都の中央には届かない", () => {
    for (const s of spawns) {
      const d = ENEMY_DEFS[s.kind];
      if (d.aggroRange <= 0) continue;
      expect(Math.hypot(s.x - SPAWN_X, s.z - SPAWN_Z), s.id).toBeGreaterThan(d.leashRange + 100);
    }
  });
});

describe("敵の強さ", () => {
  it("レベルが上がると強くなり、経験値も増える", () => {
    for (const kind of ["slime", "rabbit"] as const) {
      const lv1 = enemyStats(kind, 1);
      const lv3 = enemyStats(kind, 3);
      expect(lv3.maxHp).toBeGreaterThan(lv1.maxHp);
      expect(lv3.attack).toBeGreaterThan(lv1.attack);
      expect(enemyExp(kind, 3)).toBeGreaterThan(enemyExp(kind, 1));
    }
  });

  it("ワイルドボアはハウンドより硬く、キングボアはどの敵よりも強い。キングボアは広い突進をする", () => {
    expect(enemyStats("boar", 8).defense).toBeGreaterThan(enemyStats("wild_dog", 8).defense);
    for (const kind of ["wild_dog", "boar", "goblin"] as const) {
      expect(enemyStats("boar_king", 14).maxHp).toBeGreaterThan(enemyStats(kind, 14).maxHp * 2);
    }
    expect(ENEMY_DEFS.boar_king.sweep).toBeGreaterThan(0);
    expect(ENEMY_DEFS.boar.dashDistance).toBeGreaterThan(ENEMY_DEFS.rabbit.dashDistance);
    expect(ENEMY_DEFS.wild_dog.pack && ENEMY_DEFS.goblin.pack).toBe(true);
    expect(ENEMY_DEFS.wild_dog.surround).toBeGreaterThan(0);
  });

  it("落とすアイテムは決まった種類で、確率は 0〜1", () => {
    for (const d of Object.values(ENEMY_DEFS)) {
      for (const r of d.drops) {
        expect(ITEM_IDS).toContain(r.item);
        expect(r.chance).toBeGreaterThan(0);
        expect(r.chance).toBeLessThanOrEqual(1);
        expect(r.min).toBeLessThanOrEqual(r.max);
      }
    }
  });
});
