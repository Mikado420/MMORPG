import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HEIGHTMAP_SIZE, SPAWN_RADIUS, SPAWN_X, SPAWN_Z, isWalkable } from "@mmorpg/shared";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

describe("WorldSim（地形）", () => {
  it("王都の出現位置のまわりに現れる", () => {
    const sim = new WorldSim(heights);
    for (let i = 0; i < 50; i++) {
      sim.addPlayer(`p${i}`);
    }
    for (const p of sim.snapshot()) {
      expect(Math.hypot(p.x - SPAWN_X, p.z - SPAWN_Z)).toBeLessThanOrEqual(SPAWN_RADIUS);
      expect(isWalkable(heights, p.x, p.z)).toBe(true);
    }
  });

  it("南へ歩き続けても、海岸の崖の中には入らない", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a");
    for (let seq = 1; seq <= 1500; seq++) {
      sim.receiveInputs("a", [{ seq, mx: 0, mz: -1, dodge: false }]);
      sim.tick(1000 / 30);
    }
    const me = sim.snapshot()[0]!;
    expect(isWalkable(heights, me.x, me.z)).toBe(true);
    expect(me.z).toBeGreaterThan(-899);
    expect(me.lastSeq).toBe(1500);
  });
});
