// 職業ごとの攻撃・スキルの切り替え（client の予測と server で同じものを使う）。
// 剣士は shared/skills.ts と combat.ts、魔道士は shared/mage.ts、聖職者は shared/cleric.ts

import { tryStartAttack, type CombatTarget } from "./combat.js";
import { ARROW_COOLDOWN, ATTACK_COOLDOWN, MAGIC_BOLT_COOLDOWN } from "./constants.js";
import { CLERIC_SKILL_DEFS, tryStartClericAttack, tryStartClericSkill } from "./cleric.js";
import { SONIC_COOLDOWN } from "./clericConstants.js";
import { HUNTER_SKILL_DEFS, tryStartHunterAttack, tryStartHunterSkill } from "./hunter.js";
import { isMeleeJob, MELEE_ATTACK_DEFS, MELEE_SKILL_DEFS, tryStartMeleeAttack, tryStartMeleeSkill } from "./melee.js";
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
  if (isMeleeJob(job)) {
    const d = MELEE_SKILL_DEFS[job][skill];
    return { name: d.name, mpCost: d.mpCost, cooldown: d.cooldown };
  }
  if (job === "hunter") return HUNTER_SKILL_DEFS[skill];
  if (job === "cleric") return CLERIC_SKILL_DEFS[skill];
  if (job === "mage") return { name: MAGE_SKILL_NAMES[skill], ...MAGE_SKILL_DEFS[skill] };
  const def = SKILL_DEFS[skill];
  return { name: SWORDSMAN_SKILL_NAMES[skill], mpCost: def.mpCost, cooldown: def.cooldown };
}

/** 通常攻撃の待ち時間（秒） */
export function attackCooldown(job: JobId): number {
  if (isMeleeJob(job)) return MELEE_ATTACK_DEFS[job].cooldown;
  if (job === "hunter") return ARROW_COOLDOWN;
  if (job === "cleric") return SONIC_COOLDOWN;
  return job === "mage" ? MAGIC_BOLT_COOLDOWN : ATTACK_COOLDOWN;
}

/** 通常攻撃を始められるなら始める（始められたら true） */
export function tryStartJobAttack(job: JobId, state: MoveState, targets: Iterable<CombatTarget>): boolean {
  if (isMeleeJob(job)) return tryStartMeleeAttack(job, state, targets);
  if (job === "hunter") return tryStartHunterAttack(state, targets);
  if (job === "cleric") return tryStartClericAttack(state, targets);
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
  if (isMeleeJob(job)) return tryStartMeleeSkill(job, state, skill, targets, walkable);
  if (job === "hunter") return tryStartHunterSkill(state, skill, targets, walkable);
  if (job === "cleric") return tryStartClericSkill(state, skill);
  return job === "mage" ? tryStartMageSkill(state, skill, targets, walkable) : tryStartSkill(state, skill, targets, walkable);
}
