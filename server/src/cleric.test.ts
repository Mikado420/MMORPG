import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CLERIC_PLAY_SEC,
  CLERIC_SUPPORT_RANGE,
  HEIGHTMAP_SIZE,
  MARCH_ATTACK_MULT,
  MARCH_SEC,
  SCARECROW_MAX_HP,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  calcDamage,
  healAmount,
  newPlayerSave,
  SCARECROW_STATS,
  SONIC_POWER,
  SONIC_RANGE,
  type JobId,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { statsWithEquipment } from "./playerSim.js";
import { WorldSim } from "./worldSim.js";

// 聖職者の音撃・癒しの調べ・戦いの行進曲（効果は server が決める）

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

function progress(job: JobId): PlayerProgress {
  const save = newPlayerSave("テスト");
  save.job = job;
  return new PlayerProgress(learnSkills(save));
}

/** 聖職者 a をかかしの南に置く。others は a からのずれ（東へ dx m）で置くほかの人 */
/** 装備を含めた、その職業の Lv1 の強さ */
const statsOf = (job: JobId) => statsWithEquipment(progress(job));

function setup(others: Record<string, number> = {}) {
  const sim = new WorldSim(heights);
  const x = SCARECROW_X;
  const z = SCARECROW_Z - 8;
  sim.addPlayer("a", { x, z }, progress("cleric"));
  for (const [id, dx] of Object.entries(others)) sim.addPlayer(id, { x: x + dx, z }, progress("swordsman"));
  const seqs = new Map<string, number>();
  /** a が入力を1回送る（ほかの人は何もしない入力）。1回 tick を進める */
  const step = (attack = false, skill?: 1 | 2, mz = 0) => {
    for (const id of ["a", ...Object.keys(others)]) {
      const seq = (seqs.get(id) ?? 0) + 1;
      seqs.set(id, seq);
      const mine = id === "a";
      sim.receiveInputs(id, [{ seq, mx: 0, mz: mine ? mz : 0, dodge: false, ...(mine ? { attack, skill } : {}), aim: true }]);
    }
    sim.tick(TICK_MS);
  };
  const me = (id: string) => sim.snapshot().find((p) => p.id === id)!;
  return { sim, step, me };
}

describe("聖職者", () => {
  it("音撃は近めの中距離（8m先）の敵に飛んで当たる", () => {
    const { sim, step } = setup();
    step(true);
    for (let i = 0; i < 30; i++) step();
    const hit = sim.takeHits().find((h) => h.targetId === "scarecrow-1");
    expect(hit?.damage).toBe(calcDamage(statsOf("cleric").attack * SONIC_POWER, "none", SCARECROW_STATS));
    expect(sim.enemySnapshot().find((e) => e.kind === "scarecrow")!.hp).toBeLessThan(SCARECROW_MAX_HP);
  });

  it("音撃は届く距離の外の敵には当たらない", () => {
    const { sim, step } = setup();
    sim.teleport("a", SCARECROW_X, SCARECROW_Z - SONIC_RANGE - 4);
    step(true);
    for (let i = 0; i < 40; i++) step();
    expect(sim.takeHits().filter((h) => h.targetId === "scarecrow-1")).toHaveLength(0);
  });

  it("癒しの調べは、自分と10m以内の人だけを回復する。倒れている人は回復しない", () => {
    const { sim, step } = setup({ near: CLERIC_SUPPORT_RANGE - 1, far: CLERIC_SUPPORT_RANGE + 2, dead: 3 });
    for (const id of ["a", "near", "far"]) sim.setHp(id, 10);
    sim.setHp("dead", 0);
    step(false, 1);
    const heals = sim.takeHits().filter((h) => h.heal);
    expect(heals.map((h) => h.targetId).sort()).toEqual(["a", "near"]);
    const near = heals.find((h) => h.targetId === "near")!;
    const maxHp = statsOf("swordsman").maxHp;
    expect(near.damage).toBe(Math.min(maxHp - 10, healAmount(maxHp, statsOf("cleric").attack)));
    expect(sim.stateOf("near")!.hp).toBe(10 + near.damage);
    expect(sim.stateOf("far")!.hp).toBeLessThanOrEqual(11);
    expect(sim.stateOf("dead")!.hp).toBe(0);
  });

  it("HP が満タンの人には回復の数字を出さない（演奏は使える）", () => {
    const { sim, step, me } = setup({ near: 2 });
    step(false, 1);
    expect(sim.takeHits().filter((h) => h.heal)).toHaveLength(0);
    expect(me("a").skillCount).toBe(1);
  });

  it("戦いの行進曲は10m以内の人の攻撃力を上げ、ほかの人にも印が見え、時間で切れる", () => {
    const { sim, step, me } = setup({ near: 5, far: CLERIC_SUPPORT_RANGE + 2 });
    step(false, 2);
    expect(me("a").march).toBe(MARCH_SEC);
    expect(me("near").march).toBe(MARCH_SEC);
    expect(me("far").march).toBe(0);
    for (let i = 0; i < Math.ceil(MARCH_SEC / SIM_DT) + 2; i++) step();
    expect(me("a").march).toBe(0);
    expect(me("near").march).toBe(0);
  });

  it("行進曲のあいだは、与えるダメージが上がる", () => {
    const plain = setup();
    plain.step(true);
    for (let i = 0; i < 30; i++) plain.step();
    const base = plain.sim.takeHits().find((h) => h.targetId === "scarecrow-1")!.damage;
    const { sim, step } = setup();
    step(false, 2);
    for (let i = 0; i < 30; i++) step();
    step(true);
    for (let i = 0; i < 30; i++) step();
    const boosted = sim.takeHits().find((h) => h.targetId === "scarecrow-1")!.damage;
    expect(boosted).toBe(calcDamage(statsOf("cleric").attack * SONIC_POWER * MARCH_ATTACK_MULT, "none", SCARECROW_STATS));
    expect(boosted).toBeGreaterThan(base);
  });

  it("演奏中もゆっくり動ける（ふだんより遅い）", () => {
    const walk = setup();
    for (let i = 0; i < 20; i++) walk.step(false, undefined, -1);
    const normal = SCARECROW_Z - 8 - walk.me("a").z;
    const { step, me } = setup();
    step(false, 1, -1);
    for (let i = 0; i < 19; i++) step(false, undefined, -1);
    const playing = SCARECROW_Z - 8 - me("a").z;
    expect(playing).toBeGreaterThan(0.3);
    expect(playing).toBeLessThan(normal * 0.8);
    expect(20 * SIM_DT).toBeLessThan(CLERIC_PLAY_SEC);
  });
});
