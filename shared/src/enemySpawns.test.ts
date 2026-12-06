import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  ITEM_IDS,
  SPAWN_X,
  SPAWN_Z,
  enemyExp,
  enemyStats,
  expandCamps,
  isWalkable,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

describe("敵の出現位置", () => {
  const spawns = expandCamps();

  it("id は重ならず、かかしは scarecrow-1", () => {
    expect(new Set(spawns.map((s) => s.id)).size).toBe(spawns.length);
    expect(spawns[0]).toMatchObject({ id: "scarecrow-1", kind: "scarecrow" });
  });

  it("草原スライムと角兎がいる", () => {
    expect(spawns.filter((s) => s.kind === "slime").length).toBeGreaterThanOrEqual(6);
    expect(spawns.filter((s) => s.kind === "rabbit").length).toBeGreaterThanOrEqual(3);
  });

  it("どれも入れる場所にあり、うろつく範囲も入れる場所が多い", () => {
    for (const s of spawns) {
      expect(isWalkable(heights, s.x, s.z), s.id).toBe(true);
      const r = ENEMY_DEFS[s.kind].wanderRadius;
      let ok = 0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (isWalkable(heights, s.x + Math.sin(a) * r, s.z + Math.cos(a) * r)) ok++;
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
