// スキルツリーのしくみ（ポイント・スキルレベル・前提と解放レベル・アクティブの枠・パッシブの効果）。
// 判定と保存は server が行う。client は同じ式で画面を作る

import type { CombatStats } from "./combat.js";
import {
  PASSIVE_ATTACK_PER_LEVEL,
  PASSIVE_DEFENSE_PER_LEVEL,
  PASSIVE_MAX_HP_PER_LEVEL,
  SKILL_ACTIVE_MAX_LEVEL,
  SKILL_PASSIVE_MAX_LEVEL,
  SKILL_POINT_START_LEVEL,
  SKILL_POINTS_PER_LEVEL,
  SKILL_POWER_PER_LEVEL,
  SKILL_RESET_GOLD_PER_LEVEL,
  SKILL_SLOT_COUNT,
} from "./skillConstants.js";
import { LEGACY_LEARN_ORDER, SKILL_TREES, skillNode, type PassiveStat, type SkillNodeDef } from "./skillTrees.js";
import type { JobId } from "./save.js";
import type { SkillId } from "./skills.js";
import {
  BERSERK_ATTACK_PER_LEVEL,
  CRIT_CHANCE_PER_LEVEL,
  ELEMENT_LORE_PER_LEVEL,
  FORESIGHT_ATTACK_PER_LEVEL,
  MANA_CYCLE_REGEN_PER_LEVEL,
  UNYIELDING_DEFENSE_PER_LEVEL,
  VAMPIRIC_RATIO_PER_LEVEL,
} from "./treeSkillConstants.js";
import {
  AGILITY_SPEED_PER_LEVEL,
  BACKSTAB_CRIT_PER_LEVEL,
  BEAST_DAMAGE_PER_LEVEL,
  EAGLE_PER_LEVEL,
  FOCUS_CRIT_PER_LEVEL,
  RHYTHM_ATTACK_PER_LEVEL,
  SHADOW_SEC_PER_LEVEL,
  WILD_TRAP_POWER_PER_LEVEL,
} from "./rogueSkillConstants.js";
import { ATTUNE_REDUCE_PER_LEVEL, BOND_PER_LEVEL, CASTCUT_PER_LEVEL } from "./mageSkillConstants.js";
import {
  CHAIN_PER_LEVEL,
  GRACE_DEFENSE_PER_LEVEL,
  INSTRUMENT_PER_LEVEL,
  MERCY_PER_LEVEL,
  RESONANCE_PER_LEVEL,
} from "./clericSkillConstants.js";
import type { ExtSkillId } from "./treeSkills.js";

/** 1つの職業の、スキルの育て方（保存データとclient への知らせに入る） */
export interface JobSkillSave {
  /** スキルの id → スキルレベル（0 のものは入れない） */
  levels: Record<string, number>;
  /** アクティブの枠（SKILL_SLOT_COUNT 個。空きは null） */
  slots: (string | null)[];
}

/** スキルを上げられない理由 */
export type SkillUpFailReason = "unknown" | "not_ready" | "max" | "level" | "requires" | "points";
/** 枠にセットできない理由 */
export type SkillSlotFailReason = "unknown" | "bad_slot" | "not_active" | "not_learned";

export function emptyJobSkills(): JobSkillSave {
  return { levels: {}, slots: Array.from({ length: SKILL_SLOT_COUNT }, () => null) };
}

export function copyJobSkills(s: JobSkillSave): JobSkillSave {
  return { levels: { ...s.levels }, slots: [...s.slots] };
}

/** そのスキルの上限レベル */
export function skillMaxLevel(node: SkillNodeDef): number {
  return node.kind === "passive" ? SKILL_PASSIVE_MAX_LEVEL : SKILL_ACTIVE_MAX_LEVEL;
}

/** もう作ってあって、上げると効くスキルか（まだのものは上げられない） */
export function isSkillReady(node: SkillNodeDef): boolean {
  if (node.kind === "active") return node.impl !== undefined || node.ext !== undefined;
  if (node.kind === "passive") return node.passive !== undefined;
  return true;
}

/** そのキャラのレベルでもらえるスキルポイントの合計 */
export function skillPointsTotal(level: number): number {
  return Math.max(0, level - SKILL_POINT_START_LEVEL + 1) * SKILL_POINTS_PER_LEVEL;
}

/** 使ったポイント（スキルレベルの合計） */
export function skillPointsSpent(s: JobSkillSave): number {
  return Object.values(s.levels).reduce((a, b) => a + b, 0);
}

/** 残っているポイント */
export function skillPointsLeft(level: number, s: JobSkillSave): number {
  return skillPointsTotal(level) - skillPointsSpent(s);
}

export function skillLevelOf(s: JobSkillSave, id: string): number {
  return s.levels[id] ?? 0;
}

/** そのスキルを1つ上げられるか。上げられないときは理由 */
export function skillUpBlock(job: JobId, level: number, s: JobSkillSave, id: unknown): SkillUpFailReason | null {
  const node = typeof id === "string" ? skillNode(job, id) : undefined;
  if (!node) return "unknown";
  if (!isSkillReady(node)) return "not_ready";
  if (skillLevelOf(s, node.id) >= skillMaxLevel(node)) return "max";
  if (level < node.unlockLevel) return "level";
  if (node.requires.some((r) => skillLevelOf(s, r.id) < r.level)) return "requires";
  if (skillPointsLeft(level, s) < 1) return "points";
  return null;
}

/**
 * そのスキルを1つ上げる（s を書き換える）。上げられたら null、だめなら理由。
 * はじめて覚えたアクティブは、空いている枠があれば自動でセットする
 */
export function raiseSkill(job: JobId, level: number, s: JobSkillSave, id: unknown): SkillUpFailReason | null {
  const block = skillUpBlock(job, level, s, id);
  if (block) return block;
  const node = skillNode(job, id as string)!;
  const lv = skillLevelOf(s, node.id) + 1;
  s.levels[node.id] = lv;
  if (lv === 1 && node.kind === "active") {
    const free = s.slots.indexOf(null);
    if (free >= 0 && !s.slots.includes(node.id)) s.slots[free] = node.id;
  }
  return null;
}

/**
 * slot 番目（0 から）の枠に、覚えたアクティブをセットする（id が null なら外す）。
 * ほかの枠にあったら、そこと入れ替える。s を書き換える
 */
export function setSkillSlot(job: JobId, s: JobSkillSave, slot: unknown, id: unknown): SkillSlotFailReason | null {
  if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0 || slot >= SKILL_SLOT_COUNT) return "bad_slot";
  if (id === null) {
    s.slots[slot] = null;
    return null;
  }
  const node = typeof id === "string" ? skillNode(job, id) : undefined;
  if (!node) return "unknown";
  if (node.kind !== "active") return "not_active";
  if (skillLevelOf(s, node.id) < 1) return "not_learned";
  const old = s.slots.indexOf(node.id);
  if (old >= 0) s.slots[old] = s.slots[slot] ?? null;
  s.slots[slot] = node.id;
  return null;
}

/** 振り直しの値段（ゴールド） */
export function skillResetCost(level: number): number {
  return level * SKILL_RESET_GOLD_PER_LEVEL;
}

/** スキルレベルでの威力の倍率（Lv1 で 1。覚えていなければ 1） */
export function skillPowerScale(level: number): number {
  return 1 + SKILL_POWER_PER_LEVEL * Math.max(0, level - 1);
}

/**
 * slot 番目（0 から）の枠にあるスキルの、使うときの動きとスキルレベル。使えないなら null。
 * impl は今ある2つの技の番号、ext は新しいスキル（どちらか一方が入る）
 */
export function slotSkill(job: JobId, s: JobSkillSave, slot: number): SlotSkill | null {
  const id = s.slots[slot];
  const node = id ? skillNode(job, id) : undefined;
  const level = id ? skillLevelOf(s, id) : 0;
  if (!node || node.kind !== "active" || level < 1) return null;
  if (node.impl !== undefined) return { impl: node.impl, level };
  if (node.ext !== undefined) return { ext: node.ext, level };
  return null;
}

export type SlotSkill = { impl: SkillId; ext?: undefined; level: number } | { ext: ExtSkillId; impl?: undefined; level: number };

/** 戦っている最中に見るパッシブの効き目（スキルレベル × 1レベルあたりの値）。取っていなければ 0 */
export function passiveValue(job: JobId, s: JobSkillSave, stat: PassiveStat): number {
  let lv = 0;
  for (const node of SKILL_TREES[job]) if (node.kind === "passive" && node.passive === stat) lv += skillLevelOf(s, node.id);
  return lv * PASSIVE_PER_LEVEL[stat];
}

/** 通常攻撃の威力の倍率（通常攻撃と同じ名前のスキルのレベルで上がる。ない職業は 1） */
export function attackPowerScale(job: JobId, s: JobSkillSave): number {
  const node = SKILL_TREES[job].find((n) => n.kind === "attack");
  return node ? skillPowerScale(skillLevelOf(s, node.id)) : 1;
}

const PASSIVE_PER_LEVEL: Record<PassiveStat, number> = {
  attack: PASSIVE_ATTACK_PER_LEVEL,
  defense: PASSIVE_DEFENSE_PER_LEVEL,
  maxHp: PASSIVE_MAX_HP_PER_LEVEL,
  lowHpDefense: UNYIELDING_DEFENSE_PER_LEVEL,
  mpRegen: MANA_CYCLE_REGEN_PER_LEVEL,
  elementPower: ELEMENT_LORE_PER_LEVEL,
  berserk: BERSERK_ATTACK_PER_LEVEL,
  vampiric: VAMPIRIC_RATIO_PER_LEVEL,
  foresight: FORESIGHT_ATTACK_PER_LEVEL,
  crit: CRIT_CHANCE_PER_LEVEL,
  backstab: BACKSTAB_CRIT_PER_LEVEL,
  shadow: SHADOW_SEC_PER_LEVEL,
  rhythm: RHYTHM_ATTACK_PER_LEVEL,
  agility: AGILITY_SPEED_PER_LEVEL,
  eagle: EAGLE_PER_LEVEL,
  focus: FOCUS_CRIT_PER_LEVEL,
  beast: BEAST_DAMAGE_PER_LEVEL,
  wild: WILD_TRAP_POWER_PER_LEVEL,
  castcut: CASTCUT_PER_LEVEL,
  bond: BOND_PER_LEVEL,
  attune: ATTUNE_REDUCE_PER_LEVEL,
  instrument: INSTRUMENT_PER_LEVEL,
  mercy: MERCY_PER_LEVEL,
  resonance: RESONANCE_PER_LEVEL,
  grace: GRACE_DEFENSE_PER_LEVEL,
  chain: CHAIN_PER_LEVEL,
};

/** パッシブの効果を強さに足す（渡したものは書き換えず、写しを返す） */
export function withPassives(stats: CombatStats, job: JobId, s: JobSkillSave): CombatStats {
  return {
    ...stats,
    attack: Math.round(stats.attack * (1 + passiveValue(job, s, "attack"))),
    defense: Math.round(stats.defense * (1 + passiveValue(job, s, "defense"))),
    maxHp: Math.round(stats.maxHp * (1 + passiveValue(job, s, "maxHp"))),
  };
}

/**
 * 保存されていた育て方を読む。知らないスキル・上限を超えたレベルは直し、
 * 解放レベル・前提・ポイントに合わないものがあれば、その職業は全部振り直した形（ポイントが戻る）にする
 */
export function readJobSkills(job: JobId, level: number, raw: unknown): JobSkillSave {
  const out = emptyJobSkills();
  if (typeof raw !== "object" || raw === null) return out;
  const r = raw as { levels?: unknown; slots?: unknown };
  const levels = typeof r.levels === "object" && r.levels !== null ? (r.levels as Record<string, unknown>) : {};
  // ツリーの順に上げ直して、決まりに合うか確かめる（前提は必ずツリーで前にある）
  for (const node of SKILL_TREES[job]) {
    const v = levels[node.id];
    const want = typeof v === "number" && Number.isFinite(v) ? Math.min(skillMaxLevel(node), Math.max(0, Math.floor(v))) : 0;
    for (let i = 0; i < want; i++) {
      if (raiseSkill(job, level, out, node.id)) return emptyJobSkills();
    }
  }
  out.slots = emptyJobSkills().slots;
  const slots = Array.isArray(r.slots) ? r.slots : [];
  for (let i = 0; i < SKILL_SLOT_COUNT; i++) {
    const id = slots[i];
    if (typeof id === "string" && !out.slots.includes(id)) setSkillSlot(job, out, i, id);
  }
  return out;
}

/** スキルツリーより前の保存データの人に、今あった技を、レベルに見合うポイントの中で覚えさせて枠にセットする */
export function legacyJobSkills(job: JobId, level: number): JobSkillSave {
  const out = emptyJobSkills();
  for (const id of LEGACY_LEARN_ORDER[job]) raiseSkill(job, level, out, id);
  return out;
}

/** 今ある技（動きのあるアクティブ）をすべてスキルレベル1で覚え、枠にセットした形（解放レベル・前提・ポイントは見ない。テストと、server につながっていない1人のときに使う） */
export function allImplementedSkills(job: JobId): JobSkillSave {
  const out = emptyJobSkills();
  // 今までの技（impl）を先に枠へ入れる（1・2 キーが今までと同じ技になる）
  const nodes = [...SKILL_TREES[job]].sort((a, b) => Number(b.impl !== undefined) - Number(a.impl !== undefined));
  for (const node of nodes) {
    if (node.kind !== "active" || (node.impl === undefined && node.ext === undefined)) continue;
    out.levels[node.id] = 1;
    const free = out.slots.indexOf(null);
    if (free >= 0) out.slots[free] = node.id;
  }
  return out;
}
