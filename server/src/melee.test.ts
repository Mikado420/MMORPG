import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FLURRY_HITS,
  RAPID_SHOTS,
  HEIGHTMAP_SIZE,
  LEAP_DISTANCE,
  SCARECROW_MAX_HP,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  THIEF_ATTACK_HITS,
  isWalkable,
  newPlayerSave,
  type JobId,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 剣闘士・盗賊の攻撃とスキル（当たりは server が決める）

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

function setup(job: JobId, dx: number, dz: number): { sim: WorldSim; step: (a?: boolean, s?: 1 | 2, mx?: number, mz?: number) => void } {
  const save = newPlayerSave("テスト");
  save.job = job;
  const sim = new WorldSim(heights);
  sim.addPlayer("a", { x: SCARECROW_X + dx, z: SCARECROW_Z + dz }, new PlayerProgress(learnSkills(save)));
  let seq = 0;
  const step = (attack = false, skill?: 1 | 2, mx = 0, mz = 0) => {
    sim.receiveInputs("a", [{ seq: ++seq, mx, mz, dodge: false, attack, skill, aim: true }]);
    sim.tick(TICK_MS);
  };
  return { sim, step };
}
const hp = (sim: WorldSim) => sim.enemySnapshot().find((e) => e.kind === "scarecrow")!.hp;
const hits = (sim: WorldSim) => sim.takeHits().filter((h) => h.targetId === "scarecrow-1").length;
const wait = (step: () => void, sec: number) => {
  for (let i = 0; i < Math.ceil(sec / SIM_DT); i++) step();
};

describe("剣闘士", () => {
  it("通常攻撃は1回ずつ重く当たる", () => {
    const { sim, step } = setup("gladiator", 0, -2);
    step(true);
    expect(hits(sim)).toBe(1);
    expect(hp(sim)).toBeLessThan(SCARECROW_MAX_HP);
  });

  it("跳躍斬りは、少し遠くからでも跳んで、着地点の周りに当てる", () => {
    const { sim, step } = setup("gladiator", 0, -LEAP_DISTANCE - 2);
    // 着地点（約6m先）は、かかしの手前2mで、半径内
    step(false, 2);
    expect(hits(sim)).toBe(1);
    expect(isWalkable(heights, SCARECROW_X, SCARECROW_Z - 2)).toBe(true);
  });

  it("跳躍斬りの半径の外には当たらない", () => {
    const { sim, step } = setup("gladiator", 0, -LEAP_DISTANCE - 8);
    step(false, 2);
    expect(hits(sim)).toBe(0);
  });
});

describe("盗賊", () => {
  it("通常攻撃は2連撃で、続けて当たる", () => {
    const { sim, step } = setup("thief", 0, -2);
    step(true);
    wait(() => step(), 0.3);
    expect(hits(sim)).toBe(THIEF_ATTACK_HITS);
  });

  it("連斬は3回当たる", () => {
    const { sim, step } = setup("thief", 0, -2);
    step(false, 1);
    wait(() => step(), 0.5);
    expect(hits(sim)).toBe(FLURRY_HITS);
  });

  it("回り込みで敵の背後（北側）へ移る。近くに敵がなければ使えない", () => {
    const far = setup("thief", 0, -40);
    far.step(false, 2);
    expect(far.sim.snapshot().find((p) => p.id === "a")!.z).toBeCloseTo(SCARECROW_Z - 40, 0);
    const { sim, step } = setup("thief", 0, -4);
    step(false, 2);
    expect(sim.snapshot().find((p) => p.id === "a")!.z).toBeGreaterThan(SCARECROW_Z);
  });
});

describe("狩人", () => {
  const near = (sim: WorldSim) => sim.snapshot().find((p) => p.id === "a")!;

  it("矢は遠くの敵に飛んで当たる", () => {
    const { sim, step } = setup("hunter", 0, -20);
    step(true);
    expect(hits(sim)).toBe(0);
    wait(() => step(), 0.8);
    expect(hits(sim)).toBe(1);
    expect(hp(sim)).toBeLessThan(SCARECROW_MAX_HP);
  });

  it("速射は3本が続けて当たる", () => {
    const { sim, step } = setup("hunter", 0, -8);
    step(false, 1);
    wait(() => step(), 0.8);
    expect(hits(sim)).toBe(RAPID_SHOTS);
  });

  it("後方跳びで敵から離れ、矢を1本撃つ", () => {
    const { sim, step } = setup("hunter", 0, -4);
    step(false, 2);
    expect(near(sim).z).toBeLessThan(SCARECROW_Z - 4);
    wait(() => step(), 0.5);
    expect(hits(sim)).toBe(1);
  });
});
