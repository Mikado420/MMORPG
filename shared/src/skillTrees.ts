// 職業ごとのスキルツリーの中身（解放レベル・前提・効果）。しくみは shared/skillTree.ts。
// 剣士・剣闘士は設計資料（docs/design/skills-01〜02）の「ツリー全体」のとおり（Lv28 までの11スキル）。
// ほかの職業は Z5〜Z6 で設計資料のとおりに作る。それまでは今あるスキルだけを置く（解放レベルは仮）

import type { JobId } from "./save.js";
import type { SkillId } from "./skills.js";
import type { ExtSkillId } from "./treeSkills.js";

/**
 * スキルの種類。
 * active：枠にセットして使う。passive：取るだけで常に効く。
 * attack：通常攻撃と同じ名前のスキル（枠を使わず、レベルを上げると通常攻撃が強くなる）
 */
export type SkillKind = "active" | "passive" | "attack";

/**
 * パッシブの効果。attack・defense・maxHp は基本の強さに、スキルレベル1ごとに決まった割合を足す。
 * ほかは戦っている最中に server が見る（不屈・魔力循環・属性の理・狂戦の体・吸血の刃・見切り・会心の極み）
 */
export type PassiveStat =
  | "attack"
  | "defense"
  | "maxHp"
  | "lowHpDefense"
  | "mpRegen"
  | "elementPower"
  | "berserk"
  | "vampiric"
  | "foresight"
  | "crit";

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
  /** アクティブ：使うときの動き（スキルツリーの新しいスキル。server が当たりとダメージを決める） */
  ext?: ExtSkillId;
  /** パッシブ：上げる強さ。ないものはまだ作っていない */
  passive?: PassiveStat;
}

const BASIC = "基本";

const SWORDSMAN: readonly SkillNodeDef[] = [
  { id: "slash", name: "斬り払い", kind: "active", group: BASIC, unlockLevel: 1, requires: [], summary: "前を2回斬る", impl: 1 },
  { id: "thrust", name: "踏み込み斬り", kind: "active", group: BASIC, unlockLevel: 3, requires: [{ id: "slash", level: 2 }], summary: "踏み込んで斬る", impl: 2 },
  { id: "sword_mastery", name: "剣の心得", kind: "passive", group: BASIC, unlockLevel: 5, requires: [], summary: "攻撃が上がる", passive: "attack" },
  { id: "provoke", name: "挑発の構え", kind: "active", group: "守りの流れ", unlockLevel: 8, requires: [{ id: "slash", level: 2 }], summary: "敵の狙いを自分に向け、受けるダメージを減らす", ext: "provoke" },
  { id: "iron_body", name: "鉄壁の体", kind: "passive", group: "守りの流れ", unlockLevel: 12, requires: [{ id: "provoke", level: 2 }], summary: "最大HPが上がる", passive: "maxHp" },
  { id: "parry", name: "受け流し", kind: "active", group: "守りの流れ", unlockLevel: 18, requires: [{ id: "provoke", level: 3 }], summary: "攻撃を受け流して反撃する", ext: "parry" },
  { id: "unyielding", name: "不屈", kind: "passive", group: "守りの流れ", unlockLevel: 28, requires: [{ id: "iron_body", level: 3 }], summary: "HPが半分以下で防御が上がる", passive: "lowHpDefense" },
  { id: "flame_blade", name: "炎刃付与", kind: "active", group: "魔法剣の流れ", unlockLevel: 8, requires: [{ id: "slash", level: 2 }], summary: "通常攻撃に火の追加ダメージ", ext: "flame_blade" },
  { id: "mana_cycle", name: "魔力循環", kind: "passive", group: "魔法剣の流れ", unlockLevel: 12, requires: [{ id: "flame_blade", level: 2 }], summary: "MPの回復が速くなる", passive: "mpRegen" },
  { id: "mana_slash", name: "魔力斬", kind: "active", group: "魔法剣の流れ", unlockLevel: 18, requires: [{ id: "flame_blade", level: 3 }], summary: "魔力の斬撃を飛ばす（貫通）", ext: "mana_slash" },
  { id: "element_lore", name: "属性の理", kind: "passive", group: "魔法剣の流れ", unlockLevel: 28, requires: [{ id: "mana_cycle", level: 3 }], summary: "属性の攻撃が強くなる", passive: "elementPower" },
];

// 剣闘士は docs/design/skills-02-gladiator.md の「ツリー全体」のとおり（Lv28 までの11スキル）
const GLADIATOR: readonly SkillNodeDef[] = [
  { id: "skill1", name: "薙ぎ払い", kind: "active", group: BASIC, unlockLevel: 1, requires: [], summary: "前の広い範囲を薙ぐ", impl: 1 },
  { id: "skill2", name: "跳躍斬り", kind: "active", group: BASIC, unlockLevel: 3, requires: [{ id: "skill1", level: 2 }], summary: "前へ跳んで叩きつける", impl: 2 },
  { id: "greatsword_mastery", name: "大剣の心得", kind: "passive", group: BASIC, unlockLevel: 5, requires: [], summary: "攻撃が上がる", passive: "attack" },
  { id: "blood_surge", name: "血の昂ぶり", kind: "active", group: "狂戦の流れ", unlockLevel: 8, requires: [{ id: "skill1", level: 2 }], summary: "HPを削って攻撃と速さが上がる", ext: "blood_surge" },
  { id: "berserker_body", name: "狂戦の体", kind: "passive", group: "狂戦の流れ", unlockLevel: 12, requires: [{ id: "blood_surge", level: 2 }], summary: "HPが減るほど攻撃が上がる", passive: "berserk" },
  { id: "whirlwind", name: "旋風斬り", kind: "active", group: "狂戦の流れ", unlockLevel: 18, requires: [{ id: "blood_surge", level: 3 }], summary: "回転して周りを連続で斬る", ext: "whirlwind" },
  { id: "vampiric", name: "吸血の刃", kind: "passive", group: "狂戦の流れ", unlockLevel: 28, requires: [{ id: "berserker_body", level: 3 }], summary: "与えたダメージの一部を回復", passive: "vampiric" },
  { id: "charge_slash", name: "溜め斬り", kind: "active", group: "剣豪の流れ", unlockLevel: 8, requires: [{ id: "skill1", level: 2 }], summary: "長押しで溜めて強く斬る", ext: "charge_slash" },
  { id: "foresight", name: "見切り", kind: "passive", group: "剣豪の流れ", unlockLevel: 12, requires: [{ id: "charge_slash", level: 2 }], summary: "回避の直後の攻撃が強くなる", passive: "foresight" },
  { id: "skullsplit", name: "兜割り", kind: "active", group: "剣豪の流れ", unlockLevel: 18, requires: [{ id: "charge_slash", level: 3 }], summary: "防御を一部無視する重い一撃", ext: "skullsplit" },
  { id: "crit_extreme", name: "会心の極み", kind: "passive", group: "剣豪の流れ", unlockLevel: 28, requires: [{ id: "foresight", level: 3 }], summary: "溜め斬りが会心しやすくなる", passive: "crit" },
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
  gladiator: GLADIATOR,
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
  gladiator: ["skill1", "skill1", "skill2"],
  thief: ["skill1", "skill2"],
  hunter: ["skill1", "skill2"],
  cleric: ["skill1", "skill2"],
};
