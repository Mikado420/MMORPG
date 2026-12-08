import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BLINK_DISTANCE,
  BLINK_MP_COST,
  HEIGHTMAP_SIZE,
  MAGE_MAX_MP,
  MAGIC_PATH_STEP,
  SIM_DT,
  WORLD_HALF_SIZE,
  expandCamps,
  isWalkable,
  newPlayerSave,
  starterWeapon,
  type EnemyCamp,
} from "@mmorpg/shared";

import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { RoomSim } from "./roomSim.js";
import { WorldSim } from "./worldSim.js";

// 魔道士：魔力弾・火球の当たり判定（server）、瞬間移動が壁・範囲外へ抜けないこと、洞窟でも戦えること

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

/** 草原の、平らで入れる場所（かかしのそば） */
const FIELD = { x: 8, z: -640 };

function mageProgress(): PlayerProgress {
  const save = newPlayerSave("魔法使い");
  save.job = "mage";
  save.equipment.weapon = starterWeapon("mage");
  save.gear = [{ id: "wood_sword", quality: 1, plus: 0 }];
  return new PlayerProgress(learnSkills(save));
}

const dummies = (list: Array<[number, number]>): EnemyCamp[] =>
  list.map(([x, z]) => ({ kind: "scarecrow", level: 1, x, z, count: 1, spread: 0, facing: Math.PI }));

function makeWorld(spots: Array<[number, number]>): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(dummies(spots)), rng: () => 0.5 });
}

class Driver {
  private seq = 0;
  constructor(
    private sim: RoomSim,
    private id: string,
  ) {}

  /** 1回ぶんの入力を送り、1回ぶん計算を進める（mx, mz は向きを決めるだけの小さな値でよい） */
  step(mx = 0, mz = 0, attack = false, skill?: 1 | 2): void {
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx, mz, dodge: false, attack, skill }]);
    this.sim.tick(TICK_MS);
  }

  /** 北（+z）向きに */
  north(attack = false, skill?: 1 | 2): void {
    this.step(0, 0.01, attack, skill);
  }

  idle(sec: number): void {
    for (let i = 0; i < sec / SIM_DT; i++) this.step();
  }
}

const me = (sim: RoomSim, id: string) => sim.snapshot().find((p) => p.id === id)!;

describe("瞬間移動（スキル2）", () => {
  it("向いている方へ決まった距離を移り、MP と待ち時間を使う。待ち時間中は使えない", () => {
    const sim = makeWorld([]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(false, 2);
    const p = me(sim, "a");
    expect(p.z - FIELD.z).toBeGreaterThan(BLINK_DISTANCE - 0.5);
    expect(p.z - FIELD.z).toBeLessThan(BLINK_DISTANCE + 0.5);
    expect(p.mp).toBe(MAGE_MAX_MP - BLINK_MP_COST);
    const z = p.z;
    a.north(false, 2);
    expect(me(sim, "a").z - z).toBeLessThan(0.1);
    expect(me(sim, "a").skillCount).toBe(1);
  });

  it("入れない場所（海・急な斜面など）の手前で止まる。どこから・どの向きでも、行き先は入れる場所（実際の地形）", () => {
    let seed = 99;
    const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    let tried = 0;
    let blocked = 0;
    for (let i = 0; i < 6000 && tried < 600; i++) {
      const x = (rng() * 2 - 1) * WORLD_HALF_SIZE;
      const z = (rng() * 2 - 1) * WORLD_HALF_SIZE;
      if (!isWalkable(heights, x, z)) continue;
      tried++;
      const facing = rng() * Math.PI * 2;
      const sim = new WorldSim(heights, { spawns: [] });
      sim.addPlayer("a", { x, z }, mageProgress());
      sim.receiveInputs("a", [{ seq: 1, mx: Math.sin(facing) * 0.001, mz: Math.cos(facing) * 0.001, dodge: false, skill: 2 }]);
      sim.tick(TICK_MS);
      const p = me(sim, "a");
      const moved = Math.hypot(p.x - x, p.z - z);
      expect(isWalkable(heights, p.x, p.z)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
      expect(moved).toBeLessThanOrEqual(BLINK_DISTANCE + 0.1);
      if (moved < BLINK_DISTANCE - 0.5) blocked++;
      // 通り道を細かく見ても、入れない場所を決まった間隔以上の長さで通っていない
      let run = 0;
      for (let d = 0; d <= moved; d += 0.02) {
        const ok = isWalkable(heights, x + Math.sin(facing) * d, z + Math.cos(facing) * d);
        run = ok ? 0 : run + 0.02;
        expect(run).toBeLessThan(MAGIC_PATH_STEP + 0.03);
      }
    }
    expect(tried).toBeGreaterThan(300);
    expect(blocked).toBeGreaterThan(0);
  });

  it("大陸のふちから外へ向けて使っても、外へ出ない", () => {
    for (const [x, z, fx, fz] of [
      [WORLD_HALF_SIZE - 1, 0, 1, 0],
      [-WORLD_HALF_SIZE + 1, 0, -1, 0],
      [0, WORLD_HALF_SIZE - 1, 0, 1],
      [0, -WORLD_HALF_SIZE + 1, 0, -1],
    ] as const) {
      const sim = new WorldSim(heights, { spawns: [] });
      sim.addPlayer("a", { x, z }, mageProgress());
      sim.receiveInputs("a", [{ seq: 1, mx: fx * 0.001, mz: fz * 0.001, dodge: false, skill: 2 }]);
      sim.tick(TICK_MS);
      const p = me(sim, "a");
      expect(Math.abs(p.x)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
    }
  });
});
