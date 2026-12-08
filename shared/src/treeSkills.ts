// スキルツリーの、新しいアクティブスキルの決まり（剣士・剣闘士・盗賊・狩人・魔道士・聖職者）。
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
import {
  AIMED_COOLDOWN,
  AIMED_MP_COST,
  DANCE_COOLDOWN,
  DANCE_MP_COST,
  GALE_COOLDOWN,
  GALE_DISTANCE,
  GALE_MP_COST,
  POISON_BLADE_COOLDOWN,
  POISON_BLADE_MP_COST,
  SPREAD_COOLDOWN,
  SPREAD_MP_COST,
  STEALTH_COOLDOWN,
  TRAP_COOLDOWN,
  TRAP_MP_COST,
  WEAK_SHOT_COOLDOWN,
  WEAK_SHOT_MP_COST,
} from "./rogueSkillConstants.js";
import {
  EARTH_SPIRIT_COOLDOWN,
  EARTH_SPIRIT_MP_COST,
  FIRE_SPIRIT_COOLDOWN,
  FIRE_SPIRIT_MP_COST,
  WATER_LANCE_COOLDOWN,
  WATER_LANCE_MP_COST,
} from "./mageSkillConstants.js";
import {
  BLESSING_COOLDOWN,
  BLESSING_MP_COST,
  DISCORD_COOLDOWN,
  DISCORD_MP_COST,
  PURIFY_COOLDOWN,
  PURIFY_MP_COST,
} from "./clericSkillConstants.js";
import { leap } from "./melee.js";
import type { MoveState, WalkableFn } from "./movement.js";

/** 新しいアクティブスキルの種類（スキルツリーの id と同じ） */
export type ExtSkillId =
  | "provoke"
  | "parry"
  | "flame_blade"
  | "mana_slash"
  | "blood_surge"
  | "whirlwind"
  | "charge_slash"
  | "skullsplit"
  | "stealth"
  | "poison_blade"
  | "dance"
  | "gale"
  | "aimed_shot"
  | "weak_shot"
  | "spread_shot"
  | "trap"
  | "water_lance"
  | "fire_spirit"
  | "earth_spirit"
  | "blessing_song"
  | "purify"
  | "discord";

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
  stealth: { name: "隠密", mpCost: 0, cooldown: STEALTH_COOLDOWN },
  poison_blade: { name: "毒刃", mpCost: POISON_BLADE_MP_COST, cooldown: POISON_BLADE_COOLDOWN },
  dance: { name: "円舞", mpCost: DANCE_MP_COST, cooldown: DANCE_COOLDOWN },
  gale: { name: "疾風斬", mpCost: GALE_MP_COST, cooldown: GALE_COOLDOWN },
  aimed_shot: { name: "狙い撃ち", mpCost: AIMED_MP_COST, cooldown: AIMED_COOLDOWN, charge: true },
  weak_shot: { name: "弱点射抜き", mpCost: WEAK_SHOT_MP_COST, cooldown: WEAK_SHOT_COOLDOWN },
  spread_shot: { name: "拡散射撃", mpCost: SPREAD_MP_COST, cooldown: SPREAD_COOLDOWN },
  trap: { name: "設置罠", mpCost: TRAP_MP_COST, cooldown: TRAP_COOLDOWN },
  water_lance: { name: "水槍", mpCost: WATER_LANCE_MP_COST, cooldown: WATER_LANCE_COOLDOWN },
  fire_spirit: { name: "火の小精霊", mpCost: FIRE_SPIRIT_MP_COST, cooldown: FIRE_SPIRIT_COOLDOWN },
  earth_spirit: { name: "地の守護精霊", mpCost: EARTH_SPIRIT_MP_COST, cooldown: EARTH_SPIRIT_COOLDOWN },
  blessing_song: { name: "祝福の歌", mpCost: BLESSING_MP_COST, cooldown: BLESSING_COOLDOWN },
  purify: { name: "浄化の旋律", mpCost: PURIFY_MP_COST, cooldown: PURIFY_COOLDOWN },
  discord: { name: "不協和音", mpCost: DISCORD_MP_COST, cooldown: DISCORD_COOLDOWN },
};

/** 向きを敵へ補正して撃つ・斬るスキル（ほかは向きを変えない） */
const AIMED: ReadonlySet<ExtSkillId> = new Set(["mana_slash", "charge_slash", "skullsplit", "gale", "aimed_shot", "weak_shot", "spread_shot", "water_lance"]);

/**
 * スキルを始められるなら始める（MP を使い、向きを補正する）。始めたら true。
 * 回避中・待ち時間中（cooldownLeft）・MP 不足のときは始められない。待ち時間は呼ぶ側が持つ
 */
export function tryStartExtSkill(
  state: MoveState,
  id: ExtSkillId,
  cooldownLeft: number,
  targets: Iterable<CombatTarget>,
  walkable?: WalkableFn,
): boolean {
  const def = EXT_SKILL_DEFS[id];
  if (state.dodgeTimeLeft > 0 || cooldownLeft > 0 || state.mp < def.mpCost) return false;
  state.mp -= def.mpCost;
  state.dashTime = 0;
  if (AIMED.has(id)) state.facing = attackFacing(state, targets);
  // 疾風斬：向いている方へ駆け抜ける（入れない場所の手前で止まる。client の予測と server で同じ）
  if (id === "gale") leap(state, walkable, GALE_DISTANCE);
  return true;
}

/** 受け取った溜めの段階を 0〜上限の整数に直す（知らない値は 0） */
export function sanitizeCharge(v: unknown, max: number): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
}
