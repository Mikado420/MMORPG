import { readFileSync } from "node:fs";
import {
  BALANCE_BUILDS,
  BALANCE_GEAR_TIERS,
  BALANCE_TEST_ENEMY,
  HEIGHTMAP_SIZE,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  WEAPON_LINES,
  type EnemySpawn,
  type JobId,
  type StatSave,
} from "@mmorpg/shared";
import { PlayerProgress } from "../src/playerProgress.js";
import { WorldSim } from "../src/worldSim.js";
import { buildSave } from "./balanceBuild.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
export const JOBS: JobId[] = ["swordsman", "mage", "gladiator", "thief", "hunter", "cleric"];
export const LIMIT_SEC = 800;

/** そのレベルの敵（攻撃しない・無属性）を、その職業が倒すまでの秒数 */
export function timeToKill(job: JobId, tier: number, plus: number, stats?: Partial<StatSave>, basicOnly = false): number {
  const level = BALANCE_TEST_ENEMY.levels[tier]!;
  const gear = BALANCE_GEAR_TIERS[tier]!;
  const save = buildSave(job, level, "測定", undefined, stats);
  save.equipment = { weapon: { id: WEAPON_LINES[job][gear.weaponStage]!, quality: gear.quality, plus }, armor: null };
  const spawn: EnemySpawn = { id: "t-1", kind: BALANCE_TEST_ENEMY.kind, level, x: SCARECROW_X, z: SCARECROW_Z, facing: 0, camp: 1, slot: 0 };
  const sim = new WorldSim(heights, { spawns: [spawn], rng: () => 0.5 });
  sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, new PlayerProgress(save));
  const enemy = [...sim.enemies.alive()][0]!;
  enemy.stats.attack = 0;
  enemy.stats.maxHp = enemy.hp = BALANCE_TEST_ENEMY.hp[tier]!;
  enemy.stats.element = "none";
  const press = basicOnly ? [] : BALANCE_BUILDS[job].press;
  for (let i = 0; i < LIMIT_SEC / SIM_DT; i++) {
    const skill = press.length > 0 ? press[i % press.length] : undefined;
    sim.receiveInputs("a", [{ seq: i + 1, mx: 0, mz: 0, dodge: false, attack: true, skill, aim: true }]);
    sim.tick(TICK_MS);
    if (enemy.hp <= 0) return (i + 1) * SIM_DT;
  }
  return Infinity;
}

