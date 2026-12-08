// 剣士・剣闘士のスキルツリーの、新しいアクティブスキルの決まり。
// 待ち時間・MP・向きの補正は client の予測と server で同じ式を使う。当たりとダメージを決めるのは server

import { attackFacing, type CombatTarget } from "./combat.js";
import {
  CHARGE_COOLDOWN,
  CHARGE_MP_COST,
  FLAME_COOLDOWN,
  FLAME_MP_COST,
  MANA_SLASH_COOLDOWN,
  MANA_SLASH_MP_COST,
  PARRY_COOLDOWN,
  PROVOKE_COOLDOWN,
  SKULL_COOLDOWN,
  SKULL_MP_COST,
  SURGE_COOLDOWN,
  WHIRL_COOLDOWN,
  WHIRL_MP_COST,
} from "./treeSkillConstants.js";
import type { MoveState } from "./movement.js";

/** 新しいアクティブスキルの種類（スキルツリーの id と同じ） */
export type ExtSkillId =
  | "provoke"
  | "parry"
  | "flame_blade"
  | "mana_slash"
  | "blood_surge"
  | "whirlwind"
  | "charge_slash"
  | "skullsplit";

export interface ExtSkillDef {
  name: string;
  mpCost: number;
  cooldown: number;
  /** 長押しで溜めて使う（離したときに使う） */
  charge?: true;
}

export const EXT_SKILL_DEFS: Record<ExtSkillId, ExtSkillDef> = {
  provoke: { name: "挑発の構え", mpCost: 0, cooldown: PROVOKE_COOLDOWN },
  parry: { name: "受け流し", mpCost: 0, cooldown: PARRY_COOLDOWN },
  flame_blade: { name: "炎刃付与", mpCost: FLAME_MP_COST, cooldown: FLAME_COOLDOWN },
  mana_slash: { name: "魔力斬", mpCost: MANA_SLASH_MP_COST, cooldown: MANA_SLASH_COOLDOWN },
  blood_surge: { name: "血の昂ぶり", mpCost: 0, cooldown: SURGE_COOLDOWN },
  whirlwind: { name: "旋風斬り", mpCost: WHIRL_MP_COST, cooldown: WHIRL_COOLDOWN },
  charge_slash: { name: "溜め斬り", mpCost: CHARGE_MP_COST, cooldown: CHARGE_COOLDOWN, charge: true },
  skullsplit: { name: "兜割り", mpCost: SKULL_MP_COST, cooldown: SKULL_COOLDOWN },
};

/** 向きを敵へ補正して撃つ・斬るスキル（ほかは向きを変えない） */
const AIMED: ReadonlySet<ExtSkillId> = new Set(["mana_slash", "charge_slash", "skullsplit"]);

/**
 * スキルを始められるなら始める（MP を使い、向きを補正する）。始めたら true。
 * 回避中・待ち時間中（cooldownLeft）・MP 不足のときは始められない。待ち時間は呼ぶ側が持つ
 */
export function tryStartExtSkill(
  state: MoveState,
  id: ExtSkillId,
  cooldownLeft: number,
  targets: Iterable<CombatTarget>,
): boolean {
  const def = EXT_SKILL_DEFS[id];
  if (state.dodgeTimeLeft > 0 || cooldownLeft > 0 || state.mp < def.mpCost) return false;
  state.mp -= def.mpCost;
  state.dashTime = 0;
  if (AIMED.has(id)) state.facing = attackFacing(state, targets);
  return true;
}

/** 受け取った溜めの段階を 0〜上限の整数に直す（知らない値は 0） */
export function sanitizeCharge(v: unknown, max: number): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
}
