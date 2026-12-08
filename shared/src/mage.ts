// 魔道士の攻撃・スキルの計算：魔力弾（通常攻撃）、火球（スキル1）、瞬間移動（スキル2）。
// client の予測と server で同じ式を使う。弾の当たり判定とダメージを決めるのは server

import { attackFacing, type CombatTarget } from "./combat.js";
import {
  ARROW_POWER,
  ARROW_RADIUS,
  ARROW_RANGE,
  ARROW_SPEED,
  BACKSTEP_POWER,
  RAPID_POWER,
  BLINK_COOLDOWN,
  BLINK_DISTANCE,
  BLINK_MP_COST,
  FIREBALL_BLAST_RADIUS,
  FIREBALL_COOLDOWN,
  FIREBALL_MP_COST,
  FIREBALL_POWER,
  FIREBALL_RADIUS,
  FIREBALL_RANGE,
  FIREBALL_SPEED,
  MAGIC_BOLT_COOLDOWN,
  MAGIC_BOLT_MP_COST,
  MAGIC_BOLT_POWER,
  MAGIC_BOLT_RADIUS,
  MAGIC_BOLT_RANGE,
  MAGIC_BOLT_SPEED,
  MAGIC_PATH_STEP,
  PLAYER_RADIUS,
  WORLD_HALF_SIZE,
} from "./constants.js";
import { SONIC_POWER, SONIC_RADIUS, SONIC_RANGE, SONIC_SPEED } from "./clericConstants.js";
import type { Element } from "./combat.js";
import type { MoveState, WalkableFn } from "./movement.js";

/** 飛んでいく魔法の種類 */
export type ShotKind = "bolt" | "fireball" | "arrow" | "rapid" | "backstep" | "sonic";

/** 魔法の弾1種類ぶんの決まり */
export interface ShotDef {
  /** 攻撃力の倍率 */
  power: number;
  element: Element;
  /** 飛ぶ速さ（m/秒）、届く距離（m）、弾の半径（m） */
  speed: number;
  range: number;
  radius: number;
  /** 当たった（壁・飛びきった）場所で爆発する半径（m）。0 なら、当たった1体だけ */
  blast: number;
  /** 魔法なら true（魔法を跳ね返す敵に跳ね返される）。矢は false */
  magic: boolean;
}

export const SHOT_DEFS: Record<ShotKind, ShotDef> = {
  bolt: { power: MAGIC_BOLT_POWER, element: "none", speed: MAGIC_BOLT_SPEED, range: MAGIC_BOLT_RANGE, radius: MAGIC_BOLT_RADIUS, blast: 0, magic: true },
  arrow: { power: ARROW_POWER, element: "none", speed: ARROW_SPEED, range: ARROW_RANGE, radius: ARROW_RADIUS, blast: 0, magic: false },
  rapid: { power: RAPID_POWER, element: "none", speed: ARROW_SPEED, range: ARROW_RANGE, radius: ARROW_RADIUS, blast: 0, magic: false },
  // 聖職者の音撃（光属性。魔法ではない音の弾。骸骨兵の起き上がりを防ぎ、亡霊の物理半減も受けない）
  sonic: { power: SONIC_POWER, element: "light", speed: SONIC_SPEED, range: SONIC_RANGE, radius: SONIC_RADIUS, blast: 0, magic: false },
  backstep: { power: BACKSTEP_POWER, element: "none", speed: ARROW_SPEED, range: ARROW_RANGE, radius: ARROW_RADIUS, blast: 0, magic: false },
  fireball: {
    power: FIREBALL_POWER,
    element: "fire",
    speed: FIREBALL_SPEED,
    range: FIREBALL_RANGE,
    radius: FIREBALL_RADIUS,
    blast: FIREBALL_BLAST_RADIUS,
    magic: true,
  },
};

/** 魔道士のスキル（1：火球、2：瞬間移動）の決まり */
export const MAGE_SKILL_DEFS = {
  1: { mpCost: FIREBALL_MP_COST, cooldown: FIREBALL_COOLDOWN },
  2: { mpCost: BLINK_MP_COST, cooldown: BLINK_COOLDOWN },
} as const;

/** 飛んでいる弾（位置と、進む向き・残りの距離） */
export interface ShotState {
  x: number;
  z: number;
  /** 進む向き（長さ1） */
  dirX: number;
  dirZ: number;
  /** あと飛べる距離（m） */
  left: number;
}

/** 弾の飛び方の結果：途中で何かに当たったか、壁にぶつかったか、飛びきったか。まだ飛んでいれば null */
export type ShotEnd<T> =
  | { kind: "hit"; target: T; x: number; z: number }
  | { kind: "wall"; x: number; z: number }
  | { kind: "range"; x: number; z: number };

/** 向き facing（0 で +z、π/2 で +x）から、撃ち出す弾を作る。muzzle は体の中心から弾が出るまでの距離（m） */
export function launchShot(x: number, z: number, facing: number, range: number, muzzle = PLAYER_RADIUS): ShotState {
  const dirX = Math.sin(facing);
  const dirZ = Math.cos(facing);
  return { x: x + dirX * muzzle, z: z + dirZ * muzzle, dirX, dirZ, left: range };
}

/**
 * 弾を dist（m）だけ進める（shot を書き換える）。進む線の上で、先に起こったほうの結果を返す：
 * - 敵（体の半径＋弾の半径に触れる）に当たったら、いちばん手前の1体
 * - 壁（入れない場所）に入る手前で止まる。細かく（MAGIC_PATH_STEP ごとに）確かめるので、薄い壁もすり抜けない
 * - 飛びきったら range
 * 途中で何も起こらなければ null。壁の向こうの敵には当たらない
 */
export function advanceShot<T extends CombatTarget>(
  shot: ShotState,
  dist: number,
  radius: number,
  targets: Iterable<T>,
  walkable: WalkableFn,
): ShotEnd<T> | null {
  const d = Math.max(0, Math.min(dist, shot.left));
  const { x: x0, z: z0, dirX, dirZ } = shot;
  // 壁：進む線を細かく調べ、はじめて入れない場所に入る手前までを進める
  let reach = d;
  let wall = false;
  const steps = Math.ceil(d / MAGIC_PATH_STEP);
  for (let i = 1; i <= steps; i++) {
    const t = Math.min(d, i * MAGIC_PATH_STEP);
    if (!walkable(x0 + dirX * t, z0 + dirZ * t) || !inWorld(x0 + dirX * t, z0 + dirZ * t)) {
      reach = Math.min(d, (i - 1) * MAGIC_PATH_STEP);
      wall = true;
      break;
    }
  }
  // 敵：進める範囲（reach）の中で、はじめに触れる敵
  let hit: T | null = null;
  let hitAt = Infinity;
  for (const target of targets) {
    const t = entryDistance(x0, z0, dirX, dirZ, reach, target, radius);
    if (t !== null && t < hitAt) {
      hit = target;
      hitAt = t;
    }
  }
  if (hit) {
    shot.x = x0 + dirX * hitAt;
    shot.z = z0 + dirZ * hitAt;
    shot.left = 0;
    return { kind: "hit", target: hit, x: shot.x, z: shot.z };
  }
  shot.x = x0 + dirX * reach;
  shot.z = z0 + dirZ * reach;
  shot.left -= reach;
  if (wall) {
    shot.left = 0;
    return { kind: "wall", x: shot.x, z: shot.z };
  }
  if (shot.left <= 1e-6) return { kind: "range", x: shot.x, z: shot.z };
  return null;
}

/** 線分（始点から向きに len だけ）が、半径 radius の弾で target の体に触れはじめる位置（始点から、m）。触れなければ null */
function entryDistance(
  x0: number,
  z0: number,
  dirX: number,
  dirZ: number,
  len: number,
  target: CombatTarget,
  radius: number,
): number | null {
  const reach = target.radius + radius;
  const fx = target.x - x0;
  const fz = target.z - z0;
  // すでに重なっているなら、始点で当たったことにする
  if (fx * fx + fz * fz <= reach * reach) return 0;
  const along = fx * dirX + fz * dirZ;
  if (along < 0) return null;
  const perp2 = fx * fx + fz * fz - along * along;
  if (perp2 > reach * reach) return null;
  const t = along - Math.sqrt(reach * reach - perp2);
  return t >= 0 && t <= len ? t : null;
}

function inWorld(x: number, z: number): boolean {
  return Math.abs(x) <= WORLD_HALF_SIZE && Math.abs(z) <= WORLD_HALF_SIZE;
}

/** 爆発の中心 (x, z) から見て、体が blast（m）に届く敵 */
export function inBlast<T extends CombatTarget>(x: number, z: number, blast: number, targets: Iterable<T>): T[] {
  const list: T[] = [];
  for (const t of targets) if (Math.hypot(t.x - x, t.z - z) - t.radius <= blast) list.push(t);
  return list;
}

/**
 * 向いている方向へ BLINK_DISTANCE まで一瞬で移る。MAGIC_PATH_STEP ごとに進める場所か確かめ、
 * 入れない場所・世界の外に入る手前で止まる（壁の向こうへは行けない）。移った距離（m）を返す
 */
export function blink(state: MoveState, walkable?: WalkableFn): number {
  const dx = Math.sin(state.facing);
  const dz = Math.cos(state.facing);
  let moved = 0;
  while (moved < BLINK_DISTANCE - 1e-9) {
    const next = Math.min(BLINK_DISTANCE, moved + MAGIC_PATH_STEP);
    const nx = state.x + dx * (next - moved);
    const nz = state.z + dz * (next - moved);
    if (!inWorld(nx, nz) || (walkable && !walkable(nx, nz))) break;
    state.x = nx;
    state.z = nz;
    moved = next;
  }
  return moved;
}

/**
 * 魔力弾（通常攻撃）を撃てるなら撃つ（MP と待ち時間を決め、向きを補正する）。撃てたら true。
 * 回避中・待ち時間中・MP 不足のときは撃てない
 */
export function tryStartMageAttack(state: MoveState, targets: Iterable<CombatTarget>): boolean {
  if (state.dodgeTimeLeft > 0 || state.attackCooldownLeft > 0 || state.mp < MAGIC_BOLT_MP_COST) return false;
  state.mp -= MAGIC_BOLT_MP_COST;
  state.attackCooldownLeft = MAGIC_BOLT_COOLDOWN;
  state.dashTime = 0;
  state.facing = attackFacing(state, targets, true);
  return true;
}

/**
 * 魔道士のスキル（1：火球、2：瞬間移動）を使えるなら使う。使えたら true。
 * 火球は向きを補正する（弾は server が飛ばす）。瞬間移動はここで移る。
 * 回避中・待ち時間中・MP 不足のときは使えない。通常攻撃の待ち時間も入れ、同時に出ないようにする
 */
export function tryStartMageSkill(
  state: MoveState,
  skill: 1 | 2,
  targets: Iterable<CombatTarget>,
  walkable?: WalkableFn,
): boolean {
  const def = MAGE_SKILL_DEFS[skill];
  const left = skill === 1 ? state.slashCooldownLeft : state.thrustCooldownLeft;
  if (state.dodgeTimeLeft > 0 || left > 0 || state.mp < def.mpCost) return false;
  state.mp -= def.mpCost;
  if (skill === 1) state.slashCooldownLeft = def.cooldown;
  else state.thrustCooldownLeft = def.cooldown;
  state.attackCooldownLeft = Math.max(state.attackCooldownLeft, MAGIC_BOLT_COOLDOWN);
  state.dashTime = 0;
  if (skill === 1) {
    state.facing = attackFacing(state, targets, true);
  } else {
    blink(state, walkable);
  }
  return true;
}
