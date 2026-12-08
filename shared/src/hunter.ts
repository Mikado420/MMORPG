// 狩人（弓）の攻撃・スキルの計算：矢（通常攻撃）、速射（スキル1）、後方跳び（スキル2）。
// client の予測と server で同じ式を使う。矢の当たり判定とダメージを決めるのは server。矢の数は数えない

import { attackFacing, type CombatTarget } from "./combat.js";
import {
  ARROW_COOLDOWN,
  BACKSTEP_COOLDOWN,
  BACKSTEP_DISTANCE,
  BACKSTEP_MP_COST,
  HUNTER_AIM_RANGE,
  MAGIC_PATH_STEP,
  RAPID_COOLDOWN,
  RAPID_MP_COST,
  WORLD_HALF_SIZE,
} from "./constants.js";
import type { MoveState, WalkableFn } from "./movement.js";

/** 狩人のスキル（1：速射、2：後方跳び）の決まり */
export const HUNTER_SKILL_DEFS = {
  1: { name: "速射", mpCost: RAPID_MP_COST, cooldown: RAPID_COOLDOWN },
  2: { name: "後方跳び", mpCost: BACKSTEP_MP_COST, cooldown: BACKSTEP_COOLDOWN },
} as const;

/**
 * 向きと反対へ BACKSTEP_DISTANCE まで跳ぶ。MAGIC_PATH_STEP ごとに進める場所か確かめ、
 * 崖・壁・世界の外に入る手前で止まる（向きは変えない）。跳んだ距離（m）を返す
 */
export function backstep(state: MoveState, walkable?: WalkableFn): number {
  const dx = -Math.sin(state.facing);
  const dz = -Math.cos(state.facing);
  let moved = 0;
  while (moved < BACKSTEP_DISTANCE - 1e-9) {
    const next = Math.min(BACKSTEP_DISTANCE, moved + MAGIC_PATH_STEP);
    const nx = state.x + dx * (next - moved);
    const nz = state.z + dz * (next - moved);
    if (Math.abs(nx) > WORLD_HALF_SIZE || Math.abs(nz) > WORLD_HALF_SIZE || (walkable && !walkable(nx, nz))) break;
    state.x = nx;
    state.z = nz;
    moved = next;
  }
  return moved;
}

/** 矢（通常攻撃）を撃てるなら撃つ（待ち時間を決め、射程の中の敵へ向きを補正する）。撃てたら true。MP は使わない */
export function tryStartHunterAttack(state: MoveState, targets: Iterable<CombatTarget>): boolean {
  if (state.dodgeTimeLeft > 0 || state.attackCooldownLeft > 0) return false;
  state.attackCooldownLeft = ARROW_COOLDOWN;
  state.dashTime = 0;
  state.facing = attackFacing(state, targets, HUNTER_AIM_RANGE);
  return true;
}

/**
 * 狩人のスキルを使えるなら使う。使えたら true。向きは敵へ補正する（矢は server が飛ばす）。
 * 後方跳びは、補正した向きの反対へここで跳ぶ。回避中・待ち時間中・MP 不足のときは使えない
 */
export function tryStartHunterSkill(
  state: MoveState,
  skill: 1 | 2,
  targets: Iterable<CombatTarget>,
  walkable?: WalkableFn,
): boolean {
  const def = HUNTER_SKILL_DEFS[skill];
  const left = skill === 1 ? state.slashCooldownLeft : state.thrustCooldownLeft;
  if (state.dodgeTimeLeft > 0 || left > 0 || state.mp < def.mpCost) return false;
  state.mp -= def.mpCost;
  if (skill === 1) state.slashCooldownLeft = def.cooldown;
  else state.thrustCooldownLeft = def.cooldown;
  state.attackCooldownLeft = Math.max(state.attackCooldownLeft, ARROW_COOLDOWN);
  state.dashTime = 0;
  state.facing = attackFacing(state, targets, HUNTER_AIM_RANGE);
  if (skill === 2) backstep(state, walkable);
  return true;
}
