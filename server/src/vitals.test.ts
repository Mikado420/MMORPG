import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEIGHTMAP_SIZE,
  PLAYER_RESPAWN_SEC,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  SWORDSMAN_MAX_HP,
  SWORDSMAN_MAX_MP,
} from "@mmorpg/shared";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const FIELD = { x: -30, z: -570 };

function run(sim: WorldSim, sec: number): void {
  for (let i = 0; i < sec * 30; i++) sim.tick(1000 / 30);
}
const me = (sim: WorldSim) => sim.snapshot()[0]!;

describe("倒れたときと回復", () => {
  it("HP が 0 になると動けなくなり、時間がたつと王都で満タンで復活する", () => {
    const sim = new WorldSim(heights, { spawns: [] });
    sim.addPlayer("a", FIELD);
    sim.setHp("a", 0);
    run(sim, PLAYER_RESPAWN_SEC - 1);
    sim.receiveInputs("a", [{ seq: 1, mx: 1, mz: 0, dodge: false }]);
    run(sim, 0.5);
    expect(me(sim).hp).toBe(0);
    expect(me(sim).respawnLeft).toBeGreaterThan(0);
    expect(me(sim).x).toBe(FIELD.x);
    run(sim, 1);
    const p = me(sim);
    expect(p.hp).toBe(SWORDSMAN_MAX_HP);
    expect(p.respawnLeft).toBe(0);
    expect(Math.hypot(p.x - SPAWN_X, p.z - SPAWN_Z)).toBeLessThanOrEqual(SPAWN_RADIUS);
  });

  it("戦っていないとき、HP と MP が満タンまで回復する", () => {
    const sim = new WorldSim(heights, { spawns: [] });
    sim.addPlayer("a", FIELD);
    sim.setHp("a", 50);
    run(sim, 3);
    expect(me(sim).hp).toBeGreaterThan(50);
    run(sim, 60);
    expect(me(sim).hp).toBe(SWORDSMAN_MAX_HP);
    expect(me(sim).mp).toBe(SWORDSMAN_MAX_MP);
  });
});
