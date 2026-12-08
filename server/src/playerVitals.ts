import { clearTreeSkillState } from "./treeSkillState.js";
import {
  HP_REGEN_RATE_PER_SEC,
  buffRegenMult,
  MP_REGEN_PER_SEC,
  PLAYER_RESPAWN_SEC,
  REGEN_IDLE_SEC,
  SPAWN_RADIUS,
  SPAWN_X,
  SPAWN_Z,
  JOB_DEFS,
  createMoveState,
  jobMaxMp,
  type WalkableFn,
} from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 攻撃を当てた・受けたことを覚える（しばらく回復しなくなる） */
export function markCombat(sim: PlayerSim): void {
  sim.idleSec = 0;
}

/**
 * 倒れているときの1回ぶんの計算。復活の時間が来たら true を返す（そのあと respawn を呼ぶ）。
 * 倒れた直後は復活までの時間を決め、動きや攻撃は止める
 */
export function tickDead(sim: PlayerSim, dt: number): boolean {
  if (sim.respawnLeft <= 0) sim.respawnLeft = PLAYER_RESPAWN_SEC;
  sim.slashHitsLeft = 0;
  sim.respawnLeft = Math.max(0, sim.respawnLeft - dt);
  return sim.respawnLeft <= 0;
}

/** 復活する。(x, z) に、HP・MP を満タンにして立たせる（レベルと持ち物はそのまま） */
export function respawn(sim: PlayerSim, x: number, z: number): void {
  sim.move = createMoveState(x, z, jobMaxMp(sim.progress.job));
  sim.queue.length = 0;
  sim.tokens = 0;
  sim.hp = sim.stats.maxHp;
  sim.hpFrac = 0;
  sim.respawnLeft = 0;
  sim.idleSec = REGEN_IDLE_SEC;
  sim.slashHitsLeft = 0;
  sim.poisonLeft = 0;
  sim.poisonTimer = 0;
  sim.marchLeft = 0;
  clearTreeSkillState(sim.tree);
}

/** 生きているときの1回ぶんの計算。戦っていないあいだだけ、HP と MP が回復する（毒のあいだは HP は回復しない） */
export function regenerate(sim: PlayerSim, dt: number): void {
  sim.idleSec += dt;
  const job = sim.progress.job;
  if (sim.idleSec < REGEN_IDLE_SEC) {
    // 戦っている間は、魔道士だけ MP が少し回復する（魔力弾を撃ち続けられるように）
    sim.move.mp = Math.min(jobMaxMp(job), sim.move.mp + JOB_DEFS[job].combatMpRegen * dt);
    return;
  }
  // 魔力循環：MP の回復が速くなる
  sim.move.mp = Math.min(jobMaxMp(job), sim.move.mp + MP_REGEN_PER_SEC * (1 + sim.progress.passive("mpRegen")) * dt);
  if (sim.hp >= sim.stats.maxHp || sim.poisonLeft > 0) {
    sim.hpFrac = 0;
    return;
  }
  sim.hpFrac += sim.stats.maxHp * HP_REGEN_RATE_PER_SEC * buffRegenMult(sim.progress.currentBuff()) * dt;
  const whole = Math.floor(sim.hpFrac);
  sim.hpFrac -= whole;
  sim.hp = Math.min(sim.stats.maxHp, sim.hp + whole);
}

/** 王都の転移の石碑の前（出現位置のまわり）のどこか。入れない場所なら中心 */
export function spawnPoint(walkable: WalkableFn): { x: number; z: number } {
  const angle = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * SPAWN_RADIUS;
  const x = SPAWN_X + Math.cos(angle) * r;
  const z = SPAWN_Z + Math.sin(angle) * r;
  return walkable(x, z) ? { x, z } : { x: SPAWN_X, z: SPAWN_Z };
}
