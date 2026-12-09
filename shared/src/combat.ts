// 戦闘の計算（ダメージ、属性、通常攻撃の当たり判定、向きの補正）。
// 当たり判定とダメージを決めるのは server。client は向きの補正と攻撃の待ち時間の予測にだけ使う

import {
  AIM_ASSIST_MAX_DEG,
  AIM_ASSIST_RANGE,
  AUTO_AIM_MELEE_RANGE,
  MAGIC_BOLT_RANGE,
  MAGE_AIM_ASSIST_MAX_DEG,
  MAGE_AIM_ASSIST_RANGE,
  ATTACK_ARC_DEG,
  ATTACK_COOLDOWN,
  ATTACK_RANGE,
  DEFENSE_RATE,
  ELEMENT_STRONG_MULT,
  ELEMENT_WEAK_MULT,
  MIN_DAMAGE,
  SCARECROW_DEFENSE,
  SCARECROW_MAX_HP,
  SWORDSMAN_ATTACK,
  SWORDSMAN_DEFENSE,
  SWORDSMAN_MAX_HP,
} from "./constants.js";
import { starterEquipment, totalEquipBonus } from "./equipment.js";
import type { MoveState } from "./movement.js";

/** 属性。none は無属性 */
export type Element = "none" | "fire" | "wind" | "earth" | "water" | "light" | "dark";

/** プレイヤーと敵に共通の、戦闘の強さ */
export interface CombatStats {
  maxHp: number;
  attack: number;
  defense: number;
  /** 体の属性（受ける攻撃の有利・不利が決まる） */
  element: Element;
}

/** 剣士の強さ（今はレベルや装備がないので固定） */
export const SWORDSMAN_STATS: CombatStats = {
  maxHp: SWORDSMAN_MAX_HP,
  attack: SWORDSMAN_ATTACK,
  defense: SWORDSMAN_DEFENSE,
  element: "none",
};

/** 強さに、装備が足す攻撃力・防御力を足す */
export function withEquipBonus(base: CombatStats, bonus: { attack: number; defense: number }): CombatStats {
  return { ...base, attack: base.attack + bonus.attack, defense: base.defense + bonus.defense };
}

/** 最初の装備（樫の木剣・旅人の服）を着けた剣士の強さ（はじめての人の強さ） */
export const STARTER_STATS: CombatStats = withEquipBonus(SWORDSMAN_STATS, totalEquipBonus(starterEquipment()));

/** 訓練用のかかしの強さ（攻撃はしない） */
export const SCARECROW_STATS: CombatStats = {
  maxHp: SCARECROW_MAX_HP,
  attack: 0,
  defense: SCARECROW_DEFENSE,
  element: "none",
};

/** 火→風→地→水→火 の輪で、左が右に強い */
const STRONG_AGAINST: Partial<Record<Element, Element>> = {
  fire: "wind",
  wind: "earth",
  earth: "water",
  water: "fire",
};

/** 攻撃の属性と、受ける側の属性から、ダメージの倍率を求める */
export function elementMultiplier(attack: Element, defend: Element): number {
  if (attack === "none" || defend === "none") return 1;
  // 光と闇はお互いに弱点
  if ((attack === "light" && defend === "dark") || (attack === "dark" && defend === "light")) {
    return ELEMENT_STRONG_MULT;
  }
  if (STRONG_AGAINST[attack] === defend) return ELEMENT_STRONG_MULT;
  if (STRONG_AGAINST[defend] === attack) return ELEMENT_WEAK_MULT;
  return 1;
}

/** ダメージの計算（server で使う）。小数は四捨五入し、最低 MIN_DAMAGE */
export function calcDamage(attackPower: number, attackElement: Element, target: CombatStats): number {
  const raw = attackPower * elementMultiplier(attackElement, target.element) - target.defense * DEFENSE_RATE;
  return Math.max(MIN_DAMAGE, Math.round(raw));
}

/** 攻撃の対象になるもの（位置と体の半径） */
export interface CombatTarget {
  x: number;
  z: number;
  radius: number;
}

/** 向き a と b の差（ラジアン、0〜π） */
export function angleDiff(a: number, b: number): number {
  return Math.abs(((((b - a) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
}

/** (x, z) から見た (tx, tz) の向き（facing と同じ決まり：0 で +z、π/2 で +x） */
function facingTo(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

/** 通常攻撃の扇形に入っているか。体が攻撃する人に重なっていれば、向きに関係なく当たる */
export function isInAttackFan(
  x: number,
  z: number,
  facing: number,
  target: CombatTarget,
  range = ATTACK_RANGE,
  arcDeg = ATTACK_ARC_DEG,
): boolean {
  const dist = Math.hypot(target.x - x, target.z - z);
  if (dist - target.radius > range) return false;
  if (dist <= target.radius) return true;
  const half = (arcDeg * Math.PI) / 360;
  // 体の大きさのぶん、扇形の端を少し広げて見る
  const widen = Math.asin(Math.min(1, target.radius / dist));
  return angleDiff(facing, facingTo(x, z, target.x, target.z)) <= half + widen;
}

/**
 * 攻撃するときの向きの補正。近く（range 以内。ふだんは AIM_ASSIST_RANGE）で、向きのずれが
 * maxDeg 以内（ふだんは AIM_ASSIST_MAX_DEG）の一番近い相手へ向き直る。いなければ今の向きのまま
 */
export function aimAssistFacing(
  x: number,
  z: number,
  facing: number,
  targets: Iterable<CombatTarget>,
  range = AIM_ASSIST_RANGE,
  maxDeg = AIM_ASSIST_MAX_DEG,
): number {
  const maxDiff = (maxDeg * Math.PI) / 180;
  let best = facing;
  let bestDist = Infinity;
  for (const t of targets) {
    const dist = Math.hypot(t.x - x, t.z - z) - t.radius;
    if (dist > range || dist >= bestDist) continue;
    const to = facingTo(x, z, t.x, t.z);
    if (angleDiff(facing, to) > maxDiff) continue;
    best = to;
    bestDist = dist;
  }
  return best;
}

/**
 * 攻撃・スキルの向きを決める。自動追従が入なら、近く（剣士は8m、魔道士は弾の射程）の敵のうち
 * いちばん近い敵の方へ、横や後ろでも向く。切なら、従来の前方だけの補正。client と server で同じものを使う
 */
export function attackFacing(state: MoveState, targets: Iterable<CombatTarget>, mage: boolean | number = false): number {
  const { x, z, facing } = state;
  // mage に数を渡すと、遠距離（狩人の弓）として、その距離の中の敵に向く
  if (state.autoAim) return aimAssistFacing(x, z, facing, targets, typeof mage === "number" ? mage : mage ? MAGIC_BOLT_RANGE : AUTO_AIM_MELEE_RANGE, 180);
  if (mage) return aimAssistFacing(x, z, facing, targets, MAGE_AIM_ASSIST_RANGE, MAGE_AIM_ASSIST_MAX_DEG);
  return aimAssistFacing(x, z, facing, targets);
}

/**
 * 通常攻撃を始められるなら始める（待ち時間を設定し、向きを補正する）。始めたら true。
 * 回避中と、待ち時間中は始められない。client の予測と server で同じものを使う
 */
export function tryStartAttack(state: MoveState, targets: Iterable<CombatTarget>): boolean {
  if (state.dodgeTimeLeft > 0 || state.attackCooldownLeft > 0) return false;
  state.attackCooldownLeft = ATTACK_COOLDOWN;
  state.dashTime = 0;
  state.facing = attackFacing(state, targets);
  return true;
}
