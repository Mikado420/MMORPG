// 職業ごとのスキルツリーの中身（解放レベル・前提・効果）。しくみは shared/skillTree.ts。
// 剣士は docs/design/skills-01-swordsman.md の「ツリー全体」のとおり（Lv28 までの11スキル）。
// ほかの職業は Z4〜Z6 で設計資料のとおりに作る。それまでは今あるスキルだけを置く（解放レベルは仮）

import type { JobId } from "./save.js";
import type { SkillId } from "./skills.js";

/**
 * スキルの種類。
 * active：枠にセットして使う。passive：取るだけで常に効く。
 * attack：通常攻撃と同じ名前のスキル（枠を使わず、レベルを上げると通常攻撃が強くなる）
 */
export type SkillKind = "active" | "passive" | "attack";

/** パッシブの効果（基本の強さに、スキルレベル1ごとに決まった割合を足す） */
export type PassiveStat = "attack" | "defense" | "maxHp";

/** 前提スキルと、その必要レベル */
export interface SkillRequire {
  id: string;
  level: number;
}

/** スキル1つぶんの決まり */
export interface SkillNodeDef {
  /** 職業の中で同じものがない id（保存データに入る。変えない） */
  id: string;
  name: string;
  kind: SkillKind;
  /** まとまり（「基本」「守りの流れ」など。画面で並べるのに使う） */
  group: string;
  /** 解放されるキャラのレベル */
  unlockLevel: number;
  requires: readonly SkillRequire[];
  /** 一言の説明 */
  summary: string;
  /** アクティブ：使うときの動き（今ある職業のスキルの番号）。ないものはまだ作っていない */
  impl?: SkillId;
  /** パッシブ：上げる強さ。ないものはまだ作っていない */
  passive?: PassiveStat;
}

const BASIC = "基本";

const SWORDSMAN: readonly SkillNodeDef[] = [
  { id: "slash", name: "斬り払い", kind: "active", group: BASIC, unlockLevel: 1, requires: [], summary: "前を3回斬る", impl: 1 },
  { id: "thrust", name: "踏み込み斬り", kind: "active", group: BASIC, unlockLevel: 3, requires: [{ id: "slash", level: 2 }], summary: "踏み込んで斬る", impl: 2 },
  { id: "sword_mastery", name: "剣の心得", kind: "passive", group: BASIC, unlockLevel: 5, requires: [], summary: "攻撃が上がる", passive: "attack" },
  { id: "provoke", name: "挑発の構え", kind: "active", group: "守りの流れ", unlockLevel: 8, requires: [{ id: "slash", level: 2 }], summary: "敵の狙いを自分に向ける" },
  { id: "iron_body", name: "鉄壁の体", kind: "passive", group: "守りの流れ", unlockLevel: 12, requires: [{ id: "provoke", level: 2 }], summary: "防御が上がる", passive: "defense" },
  { id: "parry", name: "受け流し", kind: "active", group: "守りの流れ", unlockLevel: 18, requires: [{ id: "provoke", level: 3 }], summary: "攻撃を受け流して反撃する" },
  { id: "unyielding", name: "不屈", kind: "passive", group: "守りの流れ", unlockLevel: 28, requires: [{ id: "iron_body", level: 3 }], summary: "倒れにくくなる" },
  { id: "flame_blade", name: "炎刃付与", kind: "active", group: "魔法剣の流れ", unlockLevel: 8, requires: [{ id: "slash", level: 2 }], summary: "剣に炎をまとう" },
  { id: "mana_cycle", name: "魔力循環", kind: "passive", group: "魔法剣の流れ", unlockLevel: 12, requires: [{ id: "flame_blade", level: 2 }], summary: "MP がめぐりやすくなる" },
  { id: "mana_slash", name: "魔力斬", kind: "active", group: "魔法剣の流れ", unlockLevel: 18, requires: [{ id: "flame_blade", level: 3 }], summary: "魔力の刃で斬る" },
  { id: "element_lore", name: "属性の理", kind: "passive", group: "魔法剣の流れ", unlockLevel: 28, requires: [{ id: "mana_cycle", level: 3 }], summary: "属性の攻撃が強くなる" },
];

/** まだ設計資料のとおりに作っていない職業：今ある2つのスキル（と通常攻撃と同じ名前のスキル）だけ */
function legacyTree(first: string, second: string, attack?: string): readonly SkillNodeDef[] {
  const list: SkillNodeDef[] = [];
  if (attack) list.push({ id: "attack", name: attack, kind: "attack", group: BASIC, unlockLevel: 1, requires: [], summary: "通常攻撃が強くなる" });
  list.push({ id: "skill1", name: first, kind: "active", group: BASIC, unlockLevel: 1, requires: [], summary: "", impl: 1 });
  list.push({ id: "skill2", name: second, kind: "active", group: BASIC, unlockLevel: 1, requires: [], summary: "", impl: 2 });
  return list;
}

export const SKILL_TREES: Record<JobId, readonly SkillNodeDef[]> = {
  swordsman: SWORDSMAN,
  mage: legacyTree("火球", "瞬間移動", "魔力弾"),
  gladiator: legacyTree("薙ぎ払い", "跳躍斬り"),
  thief: legacyTree("連斬", "回り込み"),
  hunter: legacyTree("速射", "後方跳び"),
  cleric: legacyTree("癒しの調べ", "戦いの行進曲", "音撃"),
};

/** その職業のスキル1つの決まり（知らない id なら undefined） */
export function skillNode(job: JobId, id: string): SkillNodeDef | undefined {
  return SKILL_TREES[job].find((n) => n.id === id);
}

/** 古い保存データ（スキルツリーより前）の人に、今あるスキルを覚えさせる順番（ポイントが足りるところまで） */
export const LEGACY_LEARN_ORDER: Record<JobId, readonly string[]> = {
  swordsman: ["slash", "slash", "thrust"],
  mage: ["skill1", "skill2"],
  gladiator: ["skill1", "skill2"],
  thief: ["skill1", "skill2"],
  hunter: ["skill1", "skill2"],
  cleric: ["skill1", "skill2"],
};
