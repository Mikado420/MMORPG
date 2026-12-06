// 職業ごとの攻撃・スキルの切り替え（client の予測と server で同じものを使う）。
// 剣士は shared/skills.ts と combat.ts、魔道士は shared/mage.ts

import { tryStartAttack, type CombatTarget } from "./combat.js";
import { ATTACK_COOLDOWN, MAGIC_BOLT_COOLDOWN } from "./constants.js";
import { tryStartMageAttack, tryStartMageSkill, MAGE_SKILL_DEFS } from "./mage.js";
import type { MoveState, WalkableFn } from "./movement.js";
import type { JobId } from "./save.js";
import { SKILL_DEFS, tryStartSkill, type SkillId } from "./skills.js";

/** スキル1つぶんの表示に使う情報（名前・MP の消費・待ち時間） */
export interface SkillInfo {
  name: string;
  mpCost: number;
  cooldown: number;
}

const SWORDSMAN_SKILL_NAMES: Record<SkillId, string> = { 1: "斬り払い", 2: "踏み込み" };
const MAGE_SKILL_NAMES: Record<SkillId, string> = { 1: "火球", 2: "瞬間移動" };

/** その職業の、スキルの名前・MP の消費・待ち時間 */
export function skillInfo(job: JobId, skill: SkillId): SkillInfo {
  if (job === "mage") return { name: MAGE_SKILL_NAMES[skill], ...MAGE_SKILL_DEFS[skill] };
  const def = SKILL_DEFS[skill];
  return { name: SWORDSMAN_SKILL_NAMES[skill], mpCost: def.mpCost, cooldown: def.cooldown };
}

/** 通常攻撃の待ち時間（秒） */
export function attackCooldown(job: JobId): number {
  return job === "mage" ? MAGIC_BOLT_COOLDOWN : ATTACK_COOLDOWN;
}

/** 通常攻撃を始められるなら始める（始められたら true） */
export function tryStartJobAttack(job: JobId, state: MoveState, targets: Iterable<CombatTarget>): boolean {
  return job === "mage" ? tryStartMageAttack(state, targets) : tryStartAttack(state, targets);
}

/** スキルを始められるなら始める（始められたら true） */
export function tryStartJobSkill(
  job: JobId,
  state: MoveState,
  skill: SkillId,
  targets: Iterable<CombatTarget>,
  walkable?: WalkableFn,
): boolean {
  return job === "mage" ? tryStartMageSkill(state, skill, targets, walkable) : tryStartSkill(state, skill, targets, walkable);
}
