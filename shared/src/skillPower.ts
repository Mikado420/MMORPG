// 攻撃スキルの威力の目安（L3）。「通常攻撃1回」の何倍かで、スキルのレベル1の威力を決める。数値そのものは各スキルの定数

import {
  ARROW_POWER,
  FIREBALL_POWER,
  FLURRY_COOLDOWN,
  FLURRY_HITS,
  FLURRY_POWER,
  GLADIATOR_ATTACK_POWER,
  LEAP_COOLDOWN,
  LEAP_POWER,
  MAGIC_BOLT_POWER,
  RAPID_COOLDOWN,
  RAPID_POWER,
  RAPID_SHOTS,
  SLASH_COOLDOWN,
  SLASH_HITS,
  SLASH_POWER,
  SWEEP_COOLDOWN,
  SWEEP_POWER,
  SWORD_ATTACK_POWER,
  THIEF_ATTACK_HITS,
  THIEF_ATTACK_POWER,
  THRUST_COOLDOWN,
  THRUST_POWER,
  FIREBALL_COOLDOWN,
} from "./constants.js";
import { SONIC_POWER } from "./clericConstants.js";
import { DISCORD_COOLDOWN, DISCORD_POWER } from "./clericSkillConstants.js";
import { WATER_LANCE_COOLDOWN, WATER_LANCE_POWER } from "./mageSkillConstants.js";
import {
  AIMED_COOLDOWN,
  AIMED_POWERS,
  DANCE_COOLDOWN,
  DANCE_HITS,
  DANCE_POWER,
  GALE_COOLDOWN,
  GALE_POWER,
  SPREAD_COOLDOWN,
  SPREAD_POWER,
  TRAP_COOLDOWN,
  TRAP_POWER,
  WEAK_SHOT_COOLDOWN,
  WEAK_SHOT_POWER,
} from "./rogueSkillConstants.js";
import type { JobId } from "./save.js";
import {
  CHARGE_COOLDOWN,
  CHARGE_POWERS,
  MANA_SLASH_COOLDOWN,
  MANA_SLASH_POWER,
  SKULL_COOLDOWN,
  SKULL_POWER,
  WHIRL_COOLDOWN,
  WHIRL_HITS,
  WHIRL_POWER,
} from "./treeSkillConstants.js";

/**
 * 威力の種類
 * - single：1体に当てる（細い線で貫通する技もここ）　- area：まわりに当てる（1体あたり）
 * - multi：何度も当てる（1体に全部当たったときの合計）　- charge：溜める攻撃（段階ごとに上がる）
 */
export type SkillPowerKind = "single" | "area" | "multi" | "charge";

/** 通常攻撃1回の何倍か（レベル1）の、種類ごとの範囲 [最小, 最大]。charge は、いちばん強い段階が「大技」の範囲 */
export const SKILL_POWER_RANGE: Record<SkillPowerKind | "big", readonly [number, number]> = {
  single: [3, 5],
  area: [2, 3],
  multi: [4, 6],
  charge: [3, 5],
  big: [6, 10],
};

/** 当てた1回の威力が、通常攻撃1回のこの倍数以上なら「大技」（当たったとき、短く画面を止めて揺らす） */
export const BIG_SKILL_RATIO = 6;

/** 通常攻撃1回の攻撃力の倍率（盗賊は2連撃の合計） */
export const BASIC_ATTACK_POWER: Record<JobId, number> = {
  swordsman: SWORD_ATTACK_POWER,
  gladiator: GLADIATOR_ATTACK_POWER,
  thief: THIEF_ATTACK_POWER * THIEF_ATTACK_HITS,
  hunter: ARROW_POWER,
  mage: MAGIC_BOLT_POWER,
  cleric: SONIC_POWER,
};

/** 威力の目安を守るべき攻撃スキル。powers は、レベル1の威力（溜める攻撃は段階ごと。multi は合計） */
export interface AttackSkillPower {
  job: JobId;
  id: string;
  kind: SkillPowerKind;
  powers: readonly number[];
  cooldown: number;
}

export const ATTACK_SKILL_POWERS: readonly AttackSkillPower[] = [
  { job: "swordsman", id: "slash", kind: "multi", powers: [SLASH_POWER * SLASH_HITS], cooldown: SLASH_COOLDOWN },
  { job: "swordsman", id: "thrust", kind: "single", powers: [THRUST_POWER], cooldown: THRUST_COOLDOWN },
  { job: "swordsman", id: "mana_slash", kind: "single", powers: [MANA_SLASH_POWER], cooldown: MANA_SLASH_COOLDOWN },
  { job: "gladiator", id: "skill1", kind: "area", powers: [SWEEP_POWER], cooldown: SWEEP_COOLDOWN },
  { job: "gladiator", id: "skill2", kind: "area", powers: [LEAP_POWER], cooldown: LEAP_COOLDOWN },
  { job: "gladiator", id: "whirlwind", kind: "multi", powers: [WHIRL_POWER * WHIRL_HITS], cooldown: WHIRL_COOLDOWN },
  { job: "gladiator", id: "charge_slash", kind: "charge", powers: CHARGE_POWERS, cooldown: CHARGE_COOLDOWN },
  { job: "gladiator", id: "skullsplit", kind: "single", powers: [SKULL_POWER], cooldown: SKULL_COOLDOWN },
  { job: "thief", id: "skill1", kind: "multi", powers: [FLURRY_POWER * FLURRY_HITS], cooldown: FLURRY_COOLDOWN },
  { job: "thief", id: "dance", kind: "multi", powers: [DANCE_POWER * DANCE_HITS], cooldown: DANCE_COOLDOWN },
  { job: "thief", id: "gale", kind: "single", powers: [GALE_POWER], cooldown: GALE_COOLDOWN },
  { job: "hunter", id: "skill1", kind: "multi", powers: [RAPID_POWER * RAPID_SHOTS], cooldown: RAPID_COOLDOWN },
  { job: "hunter", id: "aimed_shot", kind: "charge", powers: AIMED_POWERS, cooldown: AIMED_COOLDOWN },
  { job: "hunter", id: "weak_shot", kind: "single", powers: [WEAK_SHOT_POWER], cooldown: WEAK_SHOT_COOLDOWN },
  { job: "hunter", id: "spread_shot", kind: "area", powers: [SPREAD_POWER], cooldown: SPREAD_COOLDOWN },
  { job: "hunter", id: "trap", kind: "area", powers: [TRAP_POWER], cooldown: TRAP_COOLDOWN },
  { job: "mage", id: "skill1", kind: "single", powers: [FIREBALL_POWER], cooldown: FIREBALL_COOLDOWN },
  { job: "mage", id: "water_lance", kind: "single", powers: [WATER_LANCE_POWER], cooldown: WATER_LANCE_COOLDOWN },
  { job: "cleric", id: "discord", kind: "area", powers: [DISCORD_POWER], cooldown: DISCORD_COOLDOWN },
];

/** 当てた1回の威力が大技か（power はスキルレベルの倍率をかけたあとの値） */
export function isBigSkillPower(job: JobId, power: number): boolean {
  return power >= BASIC_ATTACK_POWER[job] * BIG_SKILL_RATIO - 1e-9;
}
