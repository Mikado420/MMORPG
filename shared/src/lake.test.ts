import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  LAKE_BUILDINGS,
  LAKE_DOCK_LENGTH,
  LAKE_DOCK_X,
  LAKE_DOCK_Z,
  LAKE_NPCS,
  LAKE_VILLAGE_X,
  LAKE_VILLAGE_Z,
  MARSH_X,
  MARSH_Z,
  SPAWN_X,
  SPAWN_Z,
  STELES,
  VILLAGE_X,
  VILLAGE_Z,
  expandCamps,
  hillsWeight,
  inLakeWater,
  isWalkable,
  lakeShoreDistance,
  lakeWeight,
  marshWeight,
  npcSpot,
  shopAt,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

describe("湖畔の村と桟橋", () => {
  it("村の中心と石碑は入れる場所で、石碑は村のそば", () => {
    expect(isWalkable(heights, LAKE_VILLAGE_X, LAKE_VILLAGE_Z)).toBe(true);
    expect(Math.hypot(STELES.lake.x - LAKE_VILLAGE_X, STELES.lake.z - LAKE_VILLAGE_Z)).toBeLessThan(80);
  });

  it("桟橋は陸の端から湖の水の上へのびる", () => {
    expect(isWalkable(heights, LAKE_DOCK_X, LAKE_DOCK_Z)).toBe(true);
    expect(inLakeWater(LAKE_DOCK_X, LAKE_DOCK_Z)).toBe(false);
    expect(inLakeWater(LAKE_DOCK_X, LAKE_DOCK_Z + LAKE_DOCK_LENGTH)).toBe(true);
  });

  it("村の人と船頭は入れる場所に立ち、建物の中には立たない。釣り具屋の前で店が開く", () => {
    for (const n of LAKE_NPCS) {
      const p = npcSpot(n);
      expect(isWalkable(heights, p.x, p.z), n.id).toBe(true);
      for (const bd of LAKE_BUILDINGS) {
        const inside = Math.abs(p.x - (LAKE_VILLAGE_X + bd.dx)) < bd.w / 2 + 0.5 && Math.abs(p.z - (LAKE_VILLAGE_Z + bd.dz)) < bd.d / 2 + 0.5;
        expect(inside, n.id).toBe(false);
      }
    }
    expect(new Set(LAKE_NPCS.map((n) => n.id)).size).toBe(LAKE_NPCS.length);
    const fisher = npcSpot(LAKE_NPCS.find((n) => n.role === "fisher")!);
    expect(shopAt(fisher.x, fisher.z)?.id).toBe("tackle");
    const boatman = npcSpot(LAKE_NPCS.find((n) => n.role === "boatman")!);
    expect(Math.hypot(boatman.x - LAKE_DOCK_X, boatman.z - LAKE_DOCK_Z)).toBeLessThan(5);
  });

  it("村の石碑・村の中心・桟橋のまわりには、襲ってくる敵が来ない", () => {
    const spots = [STELES.lake, { x: LAKE_VILLAGE_X, z: LAKE_VILLAGE_Z }, { x: LAKE_DOCK_X, z: LAKE_DOCK_Z }];
    for (const s of expandCamps()) {
      const d = ENEMY_DEFS[s.kind];
      if (d.aggroRange <= 0) continue;
      for (const p of spots) expect(Math.hypot(s.x - p.x, s.z - p.z), s.id).toBeGreaterThan(d.leashRange + d.aggroRange + 15);
    }
  });
});

describe("鏡の湖の区間", () => {
  it("岸からの距離：湖の中は負、岸の外は正", () => {
    expect(lakeShoreDistance(-659, 199)).toBeLessThan(-200);
    expect(lakeShoreDistance(LAKE_DOCK_X, LAKE_DOCK_Z)).toBeGreaterThan(0);
    expect(lakeShoreDistance(LAKE_DOCK_X, LAKE_DOCK_Z)).toBeLessThan(15);
  });

  it("王都・草原・風車の丘は 0、湖のほとりと湖畔の村は 1。王都から村へ歩くと、なめらかに変わる", () => {
    expect(lakeWeight(SPAWN_X, SPAWN_Z)).toBe(0);
    expect(lakeWeight(-30, -570)).toBe(0);
    expect(lakeWeight(VILLAGE_X, VILLAGE_Z)).toBe(0);
    expect(lakeWeight(LAKE_VILLAGE_X, LAKE_VILLAGE_Z)).toBe(1);
    expect(lakeWeight(LAKE_DOCK_X, LAKE_DOCK_Z)).toBe(1);
    // 湖の区間と風車の丘の区間は重ならない
    for (let x = -1000; x <= 1000; x += 40) {
      for (let z = -1000; z <= 1000; z += 40) expect(Math.min(lakeWeight(x, z), hillsWeight(x, z))).toBe(0);
    }
    let prev = 0;
    const from = { x: -92, z: -685 };
    for (let t = 0; t <= 1; t += 0.005) {
      const w = lakeWeight(from.x + (LAKE_VILLAGE_X - from.x) * t, from.z + (LAKE_VILLAGE_Z - from.z) * t);
      expect(Math.abs(w - prev)).toBeLessThan(0.04);
      prev = w;
    }
    expect(prev).toBe(1);
  });

  it("湿地：湖の南の湿地と岸のまわりは湿っていて、湖の中・村・王都は湿っていない", () => {
    expect(marshWeight(MARSH_X, MARSH_Z)).toBe(1);
    expect(marshWeight(LAKE_DOCK_X, LAKE_DOCK_Z)).toBeGreaterThan(0.5);
    expect(marshWeight(-659, 199)).toBe(0);
    expect(marshWeight(LAKE_VILLAGE_X, LAKE_VILLAGE_Z)).toBe(0);
    expect(marshWeight(SPAWN_X, SPAWN_Z)).toBe(0);
  });
});
