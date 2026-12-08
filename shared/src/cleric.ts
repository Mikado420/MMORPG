// 聖職者（楽器）の攻撃・スキルの計算：音撃（通常攻撃）、癒しの調べ（スキル1）、戦いの行進曲（スキル2）。
// client の予測と server で同じ式を使う。回復量・強化・音撃の当たりを決めるのは server

import { attackFacing, type CombatTarget } from "./combat.js";
import {
  CLERIC_PLAY_SEC,
  CLERIC_SUPPORT_RANGE,
  HEAL_ATTACK_RATIO,
  HEAL_COOLDOWN,
  HEAL_MAX_HP_RATIO,
  HEAL_MP_COST,
  MARCH_COOLDOWN,
  MARCH_MP_COST,
  SONIC_COOLDOWN,
  SONIC_RANGE,
} from "./clericConstants.js";
import type { MoveState } from "./movement.js";

/** 聖職者のスキル（1：癒しの調べ、2：戦いの行進曲）の決まり */
export const CLERIC_SKILL_DEFS = {
  1: { name: "癒しの調べ", mpCost: HEAL_MP_COST, cooldown: HEAL_COOLDOWN },
  2: { name: "戦いの行進曲", mpCost: MARCH_MP_COST, cooldown: MARCH_COOLDOWN },
} as const;

/** 癒しの調べで回復する量（受ける人の最大 HP と、聖職者の攻撃力から） */
export function healAmount(targetMaxHp: number, casterAttack: number): number {
  return Math.max(1, Math.round(targetMaxHp * HEAL_MAX_HP_RATIO + casterAttack * HEAL_ATTACK_RATIO));
}

/** (x, z) の聖職者の演奏が、(tx, tz) にいる人に届くか（range は届く距離。響きの心得で広がる） */
export function inSupportRange(x: number, z: number, tx: number, tz: number, range = CLERIC_SUPPORT_RANGE): boolean {
  const dx = tx - x;
  const dz = tz - z;
  return dx * dx + dz * dz <= range * range;
}

/** 音撃（通常攻撃）を撃てるなら撃つ（待ち時間を決め、届く距離の中の敵へ向きを補正する）。撃てたら true。MP は使わない */
export function tryStartClericAttack(state: MoveState, targets: Iterable<CombatTarget>): boolean {
  if (state.dodgeTimeLeft > 0 || state.attackCooldownLeft > 0) return false;
  state.attackCooldownLeft = SONIC_COOLDOWN;
  state.dashTime = 0;
  state.facing = attackFacing(state, targets, SONIC_RANGE);
  return true;
}

/**
 * 聖職者のスキル（演奏）を使えるなら使う。使えたら true。向きは変えない。
 * 演奏のあいだ（CLERIC_PLAY_SEC）は、ゆっくり動ける。回避中・待ち時間中・MP 不足のときは使えない
 */
export function tryStartClericSkill(state: MoveState, skill: 1 | 2): boolean {
  const def = CLERIC_SKILL_DEFS[skill];
  const left = skill === 1 ? state.slashCooldownLeft : state.thrustCooldownLeft;
  if (state.dodgeTimeLeft > 0 || left > 0 || state.mp < def.mpCost) return false;
  state.mp -= def.mpCost;
  if (skill === 1) state.slashCooldownLeft = def.cooldown;
  else state.thrustCooldownLeft = def.cooldown;
  state.attackCooldownLeft = Math.max(state.attackCooldownLeft, SONIC_COOLDOWN);
  state.dashTime = 0;
  state.playLeft = CLERIC_PLAY_SEC;
  return true;
}
