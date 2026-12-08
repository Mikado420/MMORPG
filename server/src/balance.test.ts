import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BALANCE_GEAR_TIERS,
  BALANCE_MAX_RATIO,
  BALANCE_TEST_ENEMY,
  HEIGHTMAP_SIZE,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  newPlayerSave,
  starterWeapon,
  type EnemySpawn,
  type JobId,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 6職業の強さの測定（E9）。同じレベルの敵を、ふつうに戦い続けて倒すまでの時間を比べる。決まった動きだけで、乱数は使わない

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
const JOBS: JobId[] = ["swordsman", "mage", "gladiator", "thief", "hunter", "cleric"];
/** 使う攻撃スキル（毎回、使えるときに使う。後方跳び・回り込み・瞬間移動のような移るだけのものは使わない） */
const SKILLS: Record<JobId, Array<1 | 2>> = {
  swordsman: [1, 2],
  mage: [1],
  gladiator: [1, 2],
  thief: [1],
  hunter: [1],
  cleric: [],
};
const LIMIT_SEC = 120;

/** そのレベルの敵（攻撃しない・無属性）を、その職業が倒すまでの秒数 */
function timeToKill(job: JobId, tier: number): number {
  const level = BALANCE_TEST_ENEMY.levels[tier]!;
  const gear = BALANCE_GEAR_TIERS[tier]!;
  const save = newPlayerSave("測定");
  save.job = job;
  save.equipment = { weapon: { ...starterWeapon(job), quality: gear.quality, plus: gear.plus }, armor: null };
  const spawn: EnemySpawn = { id: "t-1", kind: BALANCE_TEST_ENEMY.kind, level, x: SCARECROW_X, z: SCARECROW_Z, facing: 0, camp: 1, slot: 0 };
  const sim = new WorldSim(heights, { spawns: [spawn], rng: () => 0.5 });
  sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, new PlayerProgress(learnSkills(save)));
  const enemy = [...sim.enemies.alive()][0]!;
  enemy.stats.attack = 0;
  enemy.stats.element = "none";
  const skills = SKILLS[job];
  for (let i = 0; i < LIMIT_SEC / SIM_DT; i++) {
    const skill = skills.length > 0 ? skills[i % skills.length] : undefined;
    sim.receiveInputs("a", [{ seq: i + 1, mx: 0, mz: 0, dodge: false, attack: true, skill, aim: true }]);
    sim.tick(TICK_MS);
    if (enemy.hp <= 0) return (i + 1) * SIM_DT;
  }
  return Infinity;
}

describe("6職業の強さ", () => {
  it.each([0, 1, 2])("同じレベルの敵を倒すまでの時間（段階 %i）", (tier) => {
    const times = Object.fromEntries(JOBS.map((j) => [j, timeToKill(j, tier)])) as Record<JobId, number>;
    console.log(tier, JSON.stringify(times));
    expect(Object.values(times).every((t) => t < LIMIT_SEC)).toBe(true);
    const damage = JOBS.filter((j) => j !== "cleric").map((j) => times[j]);
    expect(Math.max(...damage) / Math.min(...damage)).toBeLessThanOrEqual(BALANCE_MAX_RATIO);
  });
});
