import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BARRIER, HEIGHTMAP_SIZE, SPAWN_RADIUS, SPAWN_X, SPAWN_Z, inBarrier, isWalkable } from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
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

  /** 結界の東側から、西（聖域のほう）へ歩き続ける。記録は部屋に入るときの記録で決まる */
  function walkWest(progress: PlayerProgress): { x: number; z: number } {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: BARRIER.x + 45, z: BARRIER.z }, progress);
    for (let seq = 1; seq <= 900; seq++) {
      sim.receiveInputs("a", [{ seq, mx: -1, mz: 0, dodge: false }]);
      sim.tick(1000 / 30);
    }
    return sim.snapshot()[0]!;
  }

  it("中ボスの記録がない人は、結界の手前で止まる", () => {
    const me = walkWest(new PlayerProgress());
    expect(inBarrier(me.x, me.z)).toBe(false);
    expect(me.x).toBeGreaterThan(BARRIER.x);
  });

  it("中ボス3体の記録がある人は、結界を通って聖域のほうへ歩ける", () => {
    const progress = new PlayerProgress();
    for (const d of ["d1", "d2", "d3"] as const) progress.recordBoss(d);
    const me = walkWest(progress);
    expect(me.x).toBeLessThan(BARRIER.x - BARRIER.radius);
  });

  it("2体だけでは通れない", () => {
    const progress = new PlayerProgress();
    progress.recordBoss("d1");
    progress.recordBoss("d3");
    expect(inBarrier(walkWest(progress).x, BARRIER.z)).toBe(false);
    expect(walkWest(progress).x).toBeGreaterThan(BARRIER.x);
  });

  it("結界の中に入り込んだ記録のない人は、外へ出される", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: BARRIER.x, z: BARRIER.z });
    sim.tick(1000 / 30);
    const me = sim.snapshot()[0]!;
    expect(inBarrier(me.x, me.z)).toBe(false);
  });
});
