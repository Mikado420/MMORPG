import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEIGHTMAP_SIZE,
  HOME_STELE,
  SPAWN_X,
  SPAWN_Z,
  STELES,
  STELE_IDS,
  STELE_TOUCH_RANGE,
  STELE_USE_RANGE,
  VILLAGE_X,
  VILLAGE_Z,
  hillsWeight,
  isSteleId,
  isWalkable,
  steleAt,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

describe("転移の石碑", () => {
  it("王都・農村・湖畔の村・森の村にあり、どれも着く場所は入れる場所で、石碑のすぐ前", () => {
    expect(STELE_IDS).toEqual(["capital", "farm", "lake", "forest"]);
    expect(HOME_STELE).toBe("capital");
    expect(STELES.capital.arriveX).toBe(SPAWN_X);
    expect(STELES.capital.arriveZ).toBe(SPAWN_Z);
    for (const s of Object.values(STELES)) {
      expect(isWalkable(heights, s.x, s.z), s.id).toBe(true);
      expect(isWalkable(heights, s.arriveX, s.arriveZ), s.id).toBe(true);
      const d = Math.hypot(s.x - s.arriveX, s.z - s.arriveZ);
      expect(d, s.id).toBeLessThanOrEqual(STELE_USE_RANGE);
      // 着いたところで、すぐに触れたことにはならない距離（行ったり来たりしないように）でもよいが、使える距離ではある
      expect(STELE_TOUCH_RANGE).toBeLessThanOrEqual(STELE_USE_RANGE);
    }
  });

  it("農村の石碑は村の中にある", () => {
    expect(Math.hypot(STELES.farm.x - VILLAGE_X, STELES.farm.z - VILLAGE_Z)).toBeLessThan(15);
  });

  it("近くの石碑を見つける。遠ければ null", () => {
    expect(steleAt(STELES.farm.x + 2, STELES.farm.z)?.id).toBe("farm");
    expect(steleAt(SPAWN_X, SPAWN_Z)?.id).toBe("capital");
    expect(steleAt(STELES.farm.x + STELE_USE_RANGE + 1, STELES.farm.z)).toBeNull();
    expect(isSteleId("farm")).toBe(true);
    expect(isSteleId("toString")).toBe(false);
  });
});

describe("風車の丘の区間", () => {
  it("王都と草原は 0、農村は 1、その間はなめらかに変わる", () => {
    expect(hillsWeight(SPAWN_X, SPAWN_Z)).toBe(0);
    expect(hillsWeight(-30, -570)).toBe(0);
    expect(hillsWeight(VILLAGE_X, VILLAGE_Z)).toBe(1);
    // 王都の東門から農村へ歩くと、少しずつ増え、急に跳ねない
    let prev = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const w = hillsWeight(100 + (VILLAGE_X - 100) * t, -680 + (VILLAGE_Z + 680) * t);
      expect(Math.abs(w - prev)).toBeLessThan(0.05);
      prev = w;
    }
    expect(prev).toBe(1);
  });
});
