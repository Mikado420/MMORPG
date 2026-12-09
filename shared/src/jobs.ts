// 職業ごとの決まり（強さ・MP・名前）と、転職の結果の形（B8）。
// 転職してよいか・装備の入れ替えを決めるのは server。client は表示にだけ使う

import { withEquipBonus, type CombatStats } from "./combat.js";
import { levelHpScale } from "./level.js";
import { emptyStats, statBonusMp, statDefenseMult, statMaxHpMult, type StatSave } from "./stats.js";
import {
  CLERIC_ATTACK,
  CLERIC_DEFENSE,
  CLERIC_MAX_HP,
  CLERIC_MAX_MP,
  GLADIATOR_ATTACK,
  GLADIATOR_DEFENSE,
  GLADIATOR_MAX_HP,
  GLADIATOR_MAX_MP,
  HUNTER_ATTACK,
  HUNTER_DEFENSE,
  HUNTER_MAX_HP,
  HUNTER_MAX_MP,
  THIEF_ATTACK,
  THIEF_DEFENSE,
  THIEF_MAX_HP,
  THIEF_MAX_MP,
  MAGE_ATTACK,
  MAGE_COMBAT_MP_REGEN,
  MAGE_DEFENSE,
  MAGE_MAX_HP,
  MAGE_MAX_MP,
  SWORDSMAN_ATTACK,
  SWORDSMAN_DEFENSE,
  SWORDSMAN_MAX_HP,
  SWORDSMAN_MAX_MP,
} from "./constants.js";
import type { JobId } from "./save.js";

export interface JobDef {
  id: JobId;
  name: string;
  /** 使える武器の名前（説明に使う） */
  weaponName: string;
  /** ひとことの説明（転職の画面に出す） */
  summary: string;
  /** 装備を着ける前の強さ（体の属性は無属性） */
  stats: CombatStats;
  maxMp: number;
  /** 戦っている間にも回復する MP（1秒あたり。戦っていないときの回復とは別） */
  combatMpRegen: number;
}

export const JOB_DEFS: Record<JobId, JobDef> = {
  swordsman: {
    id: "swordsman",
    name: "剣士",
    weaponName: "剣",
    summary: "剣で戦う前衛。丈夫で、近づいて斬る",
    stats: { maxHp: SWORDSMAN_MAX_HP, attack: SWORDSMAN_ATTACK, defense: SWORDSMAN_DEFENSE, element: "none" },
    maxMp: SWORDSMAN_MAX_MP,
    combatMpRegen: 0,
  },
  mage: {
    id: "mage",
    name: "魔道士",
    weaponName: "杖",
    summary: "杖で戦う後衛。遠くへ魔法を放つが、打たれ弱い",
    stats: { maxHp: MAGE_MAX_HP, attack: MAGE_ATTACK, defense: MAGE_DEFENSE, element: "none" },
    maxMp: MAGE_MAX_MP,
    combatMpRegen: MAGE_COMBAT_MP_REGEN,
  },
  gladiator: {
    id: "gladiator",
    name: "剣闘士",
    weaponName: "大剣",
    summary: "大剣で戦う近接火力。遅いが一撃が重い",
    stats: { maxHp: GLADIATOR_MAX_HP, attack: GLADIATOR_ATTACK, defense: GLADIATOR_DEFENSE, element: "none" },
    maxMp: GLADIATOR_MAX_MP,
    combatMpRegen: 0,
  },
  thief: {
    id: "thief",
    name: "盗賊",
    weaponName: "双剣",
    summary: "双剣で戦う身軽な連撃役。打たれ弱い",
    stats: { maxHp: THIEF_MAX_HP, attack: THIEF_ATTACK, defense: THIEF_DEFENSE, element: "none" },
    maxMp: THIEF_MAX_MP,
    combatMpRegen: 0,
  },
  hunter: {
    id: "hunter",
    name: "狩人",
    weaponName: "弓",
    summary: "弓で遠くから射抜く遠距離火力",
    stats: { maxHp: HUNTER_MAX_HP, attack: HUNTER_ATTACK, defense: HUNTER_DEFENSE, element: "none" },
    maxMp: HUNTER_MAX_MP,
    combatMpRegen: 0,
  },
  cleric: {
    id: "cleric",
    name: "聖職者",
    weaponName: "楽器",
    summary: "楽器を奏でて味方を支える。攻撃は控えめ",
    stats: { maxHp: CLERIC_MAX_HP, attack: CLERIC_ATTACK, defense: CLERIC_DEFENSE, element: "none" },
    maxMp: CLERIC_MAX_MP,
    combatMpRegen: 0,
  },
};

/**
 * その職業の、装備を着ける前の強さ。最大HPはレベル（少し）と体力で上がる。
 * 攻撃・防御はレベルでは伸びない（攻撃はステータスの倍率を当てるときに、防御は playerStats でかける）。
 * 渡したものを書き換えないよう、写しを返す
 */
export function jobStats(job: JobId, level = 1, stats: StatSave = emptyStats()): CombatStats {
  const base = JOB_DEFS[job].stats;
  return { ...base, maxHp: Math.round(base.maxHp * levelHpScale(level) * statMaxHpMult(stats)) };
}

/** 職業・レベル・ステータス・装備を合わせた強さ（防御は、装備を足したあとに体力の倍率をかける） */
export function playerStats(job: JobId, level: number, stats: StatSave, equip: { attack: number; defense: number }): CombatStats {
  const s = withEquipBonus(jobStats(job, level, stats), equip);
  return { ...s, defense: Math.round(s.defense * statDefenseMult(stats)) };
}

/** その職業の、MP の最大値（知力で増える） */
export function jobMaxMp(job: JobId, stats: StatSave = emptyStats()): number {
  return JOB_DEFS[job].maxMp + statBonusMp(stats);
}

/** 転職できなかった理由（same：今の職業・unknown：知らない職業・bag_full：外す装備を入れる袋がない・far：神官から遠い・dead：倒れている） */
export type JobChangeFailReason = "same" | "unknown" | "bag_full" | "far" | "dead";

/** 転職の結果（頼んだ人にだけ届く） */
export type JobChangeOutcome = { ok: true; job: JobId } | { ok: false; reason: JobChangeFailReason };
