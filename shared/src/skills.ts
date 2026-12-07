// 剣士のスキルの計算（client の予測と server で同じ式を使う。当たり判定とダメージを決めるのは server）

import { aimAssistFacing, type CombatTarget } from "./combat.js";
import {
  ATTACK_COOLDOWN,
  SLASH_ARC_DEG,
  SLASH_COOLDOWN,
  SLASH_MP_COST,
  SLASH_POWER,
  SLASH_RANGE,
  THRUST_ARC_DEG,
  THRUST_COOLDOWN,
  THRUST_DISTANCE,
  THRUST_MP_COST,
  THRUST_POWER,
  THRUST_RANGE,
  THRUST_STEP,
  THRUST_STOP_GAP,
} from "./constants.js";
import type { MoveState, WalkableFn } from "./movement.js";

/** スキルの番号（キーの 1・2 と同じ） */
export type SkillId = 1 | 2;

/** スキル1つぶんの決まり */
export interface SkillDef {
  mpCost: number;
  cooldown: number;
  /** 1回の斬りの攻撃力の倍率 */
  power: number;
  /** 斬りの届く距離（m）と扇形の広さ（度） */
  range: number;
  arcDeg: number;
}

export const SKILL_DEFS: Record<SkillId, SkillDef> = {
  1: { mpCost: SLASH_MP_COST, cooldown: SLASH_COOLDOWN, power: SLASH_POWER, range: SLASH_RANGE, arcDeg: SLASH_ARC_DEG },
  2: { mpCost: THRUST_MP_COST, cooldown: THRUST_COOLDOWN, power: THRUST_POWER, range: THRUST_RANGE, arcDeg: THRUST_ARC_DEG },
};

/** そのスキルの、次に使えるまでの残り時間（秒） */
export function skillCooldownLeft(state: MoveState, skill: SkillId): number {
  return skill === 1 ? state.slashCooldownLeft : state.thrustCooldownLeft;
}

/**
 * スキルを始められるなら始める（待ち時間と MP を決め、向きを補正し、踏み込み斬りなら進む）。始めたら true。
 * 回避中・待ち時間中・MP 不足のときは始められない。
 * 通常攻撃の待ち時間も入れ、通常攻撃と同時に出ないようにする
 */
export function tryStartSkill(
  state: MoveState,
  skill: SkillId,
  targets: Iterable<CombatTarget>,
  walkable?: WalkableFn,
): boolean {
  const def = SKILL_DEFS[skill];
  if (state.dodgeTimeLeft > 0 || skillCooldownLeft(state, skill) > 0 || state.mp < def.mpCost) return false;
  state.mp -= def.mpCost;
  if (skill === 1) state.slashCooldownLeft = def.cooldown;
  else state.thrustCooldownLeft = def.cooldown;
  state.attackCooldownLeft = Math.max(state.attackCooldownLeft, ATTACK_COOLDOWN);
  state.dashTime = 0;
  const list = [...targets];
  state.facing = aimAssistFacing(state.x, state.z, state.facing, list);
  if (skill === 2) dashForward(state, list, walkable);
  return true;
}

/** 向いている方向へ THRUST_DISTANCE まで一瞬で進む。敵に近づいたら手前で止まり、入れない場所の手前でも止まる */
function dashForward(state: MoveState, targets: CombatTarget[], walkable?: WalkableFn): void {
  const dx = Math.sin(state.facing);
  const dz = Math.cos(state.facing);
  for (let d = 0; d < THRUST_DISTANCE - 1e-6; ) {
    if (targets.some((t) => Math.hypot(t.x - state.x, t.z - state.z) - t.radius <= THRUST_STOP_GAP)) return;
    const step = Math.min(THRUST_STEP, THRUST_DISTANCE - d);
    const nx = state.x + dx * step;
    const nz = state.z + dz * step;
    if (walkable && !walkable(nx, nz)) return;
    state.x = nx;
    state.z = nz;
    d += step;
  }
}
