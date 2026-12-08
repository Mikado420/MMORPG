// 剣闘士（大剣）と盗賊（双剣）の攻撃・スキルの計算。client の予測と server で同じ式を使う。
// 当たり判定とダメージを決めるのは server

import { attackFacing, type CombatTarget } from "./combat.js";
import {
  FLANK_COOLDOWN,
  FLANK_GAP,
  FLANK_MP_COST,
  FLANK_RANGE,
  FLURRY_ARC_DEG,
  FLURRY_COOLDOWN,
  FLURRY_HITS,
  FLURRY_HIT_INTERVAL,
  FLURRY_MP_COST,
  FLURRY_POWER,
  FLURRY_RANGE,
  GLADIATOR_ATTACK_ARC_DEG,
  GLADIATOR_ATTACK_COOLDOWN,
  GLADIATOR_ATTACK_POWER,
  GLADIATOR_ATTACK_RANGE,
  LEAP_COOLDOWN,
  LEAP_DISTANCE,
  LEAP_MP_COST,
  LEAP_POWER,
  LEAP_RADIUS,
  MAGIC_PATH_STEP,
  SWEEP_ARC_DEG,
  SWEEP_COOLDOWN,
  SWEEP_MP_COST,
  SWEEP_POWER,
  SWEEP_RANGE,
  THIEF_ATTACK_ARC_DEG,
  THIEF_ATTACK_COOLDOWN,
  THIEF_ATTACK_HITS,
  THIEF_ATTACK_HIT_INTERVAL,
  THIEF_ATTACK_POWER,
  THIEF_ATTACK_RANGE,
  WORLD_HALF_SIZE,
} from "./constants.js";
import type { MoveState, WalkableFn } from "./movement.js";
import type { JobId } from "./save.js";

export type MeleeJob = "gladiator" | "thief";

export function isMeleeJob(job: JobId): job is MeleeJob {
  return job === "gladiator" || job === "thief";
}

/** 扇形で斬る攻撃（通常攻撃・薙ぎ払い・連斬）。hits 回、interval 秒おきに斬る */
export interface FanDef {
  power: number;
  range: number;
  arcDeg: number;
  hits: number;
  hitInterval: number;
}

export const MELEE_ATTACK_DEFS: Record<MeleeJob, FanDef & { cooldown: number }> = {
  gladiator: {
    cooldown: GLADIATOR_ATTACK_COOLDOWN,
    power: GLADIATOR_ATTACK_POWER,
    range: GLADIATOR_ATTACK_RANGE,
    arcDeg: GLADIATOR_ATTACK_ARC_DEG,
    hits: 1,
    hitInterval: 0,
  },
  thief: {
    cooldown: THIEF_ATTACK_COOLDOWN,
    power: THIEF_ATTACK_POWER,
    range: THIEF_ATTACK_RANGE,
    arcDeg: THIEF_ATTACK_ARC_DEG,
    hits: THIEF_ATTACK_HITS,
    hitInterval: THIEF_ATTACK_HIT_INTERVAL,
  },
};

/** スキル1つぶんの決まり。fan は扇形、leap は着地点の周り（radius）、flank は敵の背後へ移るだけ */
export interface MeleeSkillDef {
  name: string;
  mpCost: number;
  cooldown: number;
  kind: "fan" | "leap" | "flank";
  fan: FanDef;
  /** leap：着地点の周りの半径（m） */
  radius: number;
}

const NO_FAN: FanDef = { power: 0, range: 0, arcDeg: 0, hits: 0, hitInterval: 0 };

export const MELEE_SKILL_DEFS: Record<MeleeJob, Record<1 | 2, MeleeSkillDef>> = {
  gladiator: {
    1: {
      name: "薙ぎ払い",
      mpCost: SWEEP_MP_COST,
      cooldown: SWEEP_COOLDOWN,
      kind: "fan",
      fan: { power: SWEEP_POWER, range: SWEEP_RANGE, arcDeg: SWEEP_ARC_DEG, hits: 1, hitInterval: 0 },
      radius: 0,
    },
    2: {
      name: "跳躍斬り",
      mpCost: LEAP_MP_COST,
      cooldown: LEAP_COOLDOWN,
      kind: "leap",
      fan: { ...NO_FAN, power: LEAP_POWER, hits: 1 },
      radius: LEAP_RADIUS,
    },
  },
  thief: {
    1: {
      name: "連斬",
      mpCost: FLURRY_MP_COST,
      cooldown: FLURRY_COOLDOWN,
      kind: "fan",
      fan: { power: FLURRY_POWER, range: FLURRY_RANGE, arcDeg: FLURRY_ARC_DEG, hits: FLURRY_HITS, hitInterval: FLURRY_HIT_INTERVAL },
      radius: 0,
    },
    2: { name: "回り込み", mpCost: FLANK_MP_COST, cooldown: FLANK_COOLDOWN, kind: "flank", fan: NO_FAN, radius: 0 },
  },
};

function inWorld(x: number, z: number): boolean {
  return Math.abs(x) <= WORLD_HALF_SIZE && Math.abs(z) <= WORLD_HALF_SIZE;
}

/** 向いている方向へ distance（ふつうは LEAP_DISTANCE）まで跳ぶ。入れない場所・世界の外の手前で止まる。跳んだ距離（m）を返す */
export function leap(state: MoveState, walkable?: WalkableFn, distance = LEAP_DISTANCE): number {
  const dx = Math.sin(state.facing);
  const dz = Math.cos(state.facing);
  let moved = 0;
  while (moved < distance - 1e-9) {
    const next = Math.min(distance, moved + MAGIC_PATH_STEP);
    const nx = state.x + dx * (next - moved);
    const nz = state.z + dz * (next - moved);
    if (!inWorld(nx, nz) || (walkable && !walkable(nx, nz))) break;
    state.x = nx;
    state.z = nz;
    moved = next;
  }
  return moved;
}

/** 近く（FLANK_RANGE 以内）で向いている方の敵のうち一番近いものの背後の位置。なければ null */
export function flankDestination(
  state: MoveState,
  targets: Iterable<CombatTarget>,
  walkable?: WalkableFn,
): { x: number; z: number; facing: number } | null {
  let best: CombatTarget | null = null;
  let bestDist = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - state.x, t.z - state.z) - t.radius;
    if (d <= FLANK_RANGE && d < bestDist) {
      best = t;
      bestDist = d;
    }
  }
  if (!best) return null;
  const len = Math.hypot(best.x - state.x, best.z - state.z);
  if (len < 1e-6) return null;
  const ux = (best.x - state.x) / len;
  const uz = (best.z - state.z) / len;
  // 敵の向こう側（こちらから見て奥）へ。壁や崖を越えて入らないよう、道のりも細かく確かめる
  const dist = len + best.radius + FLANK_GAP;
  for (let d = MAGIC_PATH_STEP; ; d = Math.min(dist, d + MAGIC_PATH_STEP)) {
    const x = state.x + ux * d;
    const z = state.z + uz * d;
    if (!inWorld(x, z) || (walkable && !walkable(x, z))) return null;
    if (d >= dist) return { x, z, facing: Math.atan2(-ux, -uz) };
  }
}

/** 通常攻撃を始められるなら始める（待ち時間を決め、向きを補正する）。始めたら true */
export function tryStartMeleeAttack(job: MeleeJob, state: MoveState, targets: Iterable<CombatTarget>): boolean {
  if (state.dodgeTimeLeft > 0 || state.attackCooldownLeft > 0) return false;
  state.attackCooldownLeft = MELEE_ATTACK_DEFS[job].cooldown;
  state.dashTime = 0;
  state.facing = attackFacing(state, targets);
  return true;
}

/**
 * スキルを始められるなら始める。始めたら true。
 * 回避中・待ち時間中・MP 不足のときは始められない。回り込みは、近くに敵がいない・背後に入れないときも始めない
 */
export function tryStartMeleeSkill(
  job: MeleeJob,
  state: MoveState,
  skill: 1 | 2,
  targets: Iterable<CombatTarget>,
  walkable?: WalkableFn,
): boolean {
  const def = MELEE_SKILL_DEFS[job][skill];
  const left = skill === 1 ? state.slashCooldownLeft : state.thrustCooldownLeft;
  if (state.dodgeTimeLeft > 0 || left > 0 || state.mp < def.mpCost) return false;
  const list = [...targets];
  const facing = attackFacing(state, list);
  let flank: { x: number; z: number; facing: number } | null = null;
  if (def.kind === "flank") {
    state.facing = facing;
    flank = flankDestination(state, list, walkable);
    if (!flank) return false;
  }
  state.mp -= def.mpCost;
  if (skill === 1) state.slashCooldownLeft = def.cooldown;
  else state.thrustCooldownLeft = def.cooldown;
  state.attackCooldownLeft = Math.max(state.attackCooldownLeft, MELEE_ATTACK_DEFS[job].cooldown);
  state.dashTime = 0;
  state.facing = facing;
  if (def.kind === "leap") leap(state, walkable);
  if (flank) {
    state.x = flank.x;
    state.z = flank.z;
    state.facing = flank.facing;
  }
  return true;
}
