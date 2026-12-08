// 職業ごとのスキルツリーの中身（解放レベル・前提・効果）。しくみは shared/skillTree.ts。
// 剣士・剣闘士は設計資料（docs/design/skills-01〜02）の「ツリー全体」のとおり（Lv28 までの11スキル）。
// 盗賊・狩人は Z5、魔道士・聖職者は Z6 で同じ。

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
 * ほかは戦っている最中に server が見る（不屈・魔力循環・属性の理・狂戦の体・吸血の刃・見切り・会心の極み・急所狙い・影の心得・舞の拍子・軽業・鷹の目・集中・獣狩り・野生の勘・詠唱短縮・精霊との絆・精霊同調・楽器の心得・慈愛・響きの心得・聖なる加護・旋律の連鎖）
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
  | "crit"
  | "backstab"
  | "shadow"
  | "rhythm"
  | "agility"
  | "eagle"
  | "focus"
  | "beast"
  | "wild"
  | "castcut"
  | "bond"
  | "attune"
  | "instrument"
  | "mercy"
  | "resonance"
  | "grace"
  | "chain";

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

// 盗賊は docs/design/skills-03-thief.md の「ツリー全体」のとおり（Lv28 までの11スキル）
const THIEF: readonly SkillNodeDef[] = [
  { id: "skill1", name: "連斬", kind: "active", group: BASIC, unlockLevel: 1, requires: [], summary: "前へ素早く3連続で斬る", impl: 1 },
  { id: "skill2", name: "回り込み", kind: "active", group: BASIC, unlockLevel: 3, requires: [{ id: "skill1", level: 2 }], summary: "敵の背後へ素早く回り込む", impl: 2 },
  { id: "dual_mastery", name: "双剣の心得", kind: "passive", group: BASIC, unlockLevel: 5, requires: [], summary: "攻撃が上がる", passive: "attack" },
  { id: "stealth", name: "隠密", kind: "active", group: "暗殺の流れ", unlockLevel: 8, requires: [{ id: "skill1", level: 2 }], summary: "姿を消して狙われない。最初の攻撃は大ダメージ", ext: "stealth" },
  { id: "backstab", name: "急所狙い", kind: "passive", group: "暗殺の流れ", unlockLevel: 12, requires: [{ id: "stealth", level: 2 }], summary: "背後からの攻撃が会心しやすい", passive: "backstab" },
  { id: "poison_blade", name: "毒刃", kind: "active", group: "暗殺の流れ", unlockLevel: 18, requires: [{ id: "stealth", level: 3 }], summary: "攻撃に毒（継続ダメージ）を付ける", ext: "poison_blade" },
  { id: "shadow_lore", name: "影の心得", kind: "passive", group: "暗殺の流れ", unlockLevel: 28, requires: [{ id: "backstab", level: 3 }], summary: "隠密の時間が延びる", passive: "shadow" },
  { id: "dance", name: "円舞", kind: "active", group: "剣舞の流れ", unlockLevel: 8, requires: [{ id: "skill1", level: 2 }], summary: "回転して周囲を4連続で斬る", ext: "dance" },
  { id: "rhythm", name: "舞の拍子", kind: "passive", group: "剣舞の流れ", unlockLevel: 12, requires: [{ id: "dance", level: 2 }], summary: "続けて使うほど攻撃が上がる", passive: "rhythm" },
  { id: "gale", name: "疾風斬", kind: "active", group: "剣舞の流れ", unlockLevel: 18, requires: [{ id: "dance", level: 3 }], summary: "駆け抜けながら通り道の敵を斬る", ext: "gale" },
  { id: "agility", name: "軽業", kind: "passive", group: "剣舞の流れ", unlockLevel: 28, requires: [{ id: "rhythm", level: 3 }], summary: "回避の直後、通常攻撃が速くなる", passive: "agility" },
];

// 狩人は docs/design/skills-04-hunter.md の「ツリー全体」のとおり（Lv28 までの11スキル）
const HUNTER: readonly SkillNodeDef[] = [
  { id: "skill1", name: "速射", kind: "active", group: BASIC, unlockLevel: 1, requires: [], summary: "素早く2連続で矢を放つ", impl: 1 },
  { id: "skill2", name: "後方跳び", kind: "active", group: BASIC, unlockLevel: 3, requires: [{ id: "skill1", level: 2 }], summary: "後ろへ跳びながら矢を放つ", impl: 2 },
  { id: "bow_mastery", name: "弓の心得", kind: "passive", group: BASIC, unlockLevel: 5, requires: [], summary: "攻撃が上がる", passive: "attack" },
  { id: "aimed_shot", name: "狙い撃ち", kind: "active", group: "狙撃の流れ", unlockLevel: 8, requires: [{ id: "skill1", level: 2 }], summary: "長押しで溜めて放つ強い一矢", ext: "aimed_shot" },
  { id: "eagle_eye", name: "鷹の目", kind: "passive", group: "狙撃の流れ", unlockLevel: 12, requires: [{ id: "aimed_shot", level: 2 }], summary: "射程が伸び、遠い敵ほど強く当たる", passive: "eagle" },
  { id: "weak_shot", name: "弱点射抜き", kind: "active", group: "狙撃の流れ", unlockLevel: 18, requires: [{ id: "aimed_shot", level: 3 }], summary: "弱点に当てると会心が確定する", ext: "weak_shot" },
  { id: "focus", name: "集中", kind: "passive", group: "狙撃の流れ", unlockLevel: 28, requires: [{ id: "eagle_eye", level: 3 }], summary: "動かずにいると会心率が上がる", passive: "focus" },
  { id: "spread_shot", name: "拡散射撃", kind: "active", group: "野伏の流れ", unlockLevel: 8, requires: [{ id: "skill1", level: 2 }], summary: "扇形に5本の矢を放つ", ext: "spread_shot" },
  { id: "beast_hunter", name: "獣狩り", kind: "passive", group: "野伏の流れ", unlockLevel: 12, requires: [{ id: "spread_shot", level: 2 }], summary: "獣と飛ぶ敵へのダメージが上がる", passive: "beast" },
  { id: "trap", name: "設置罠", kind: "active", group: "野伏の流れ", unlockLevel: 18, requires: [{ id: "spread_shot", level: 3 }], summary: "足元に罠を置く。踏んだ敵は動けなくなる", ext: "trap" },
  { id: "wild_sense", name: "野生の勘", kind: "passive", group: "野伏の流れ", unlockLevel: 28, requires: [{ id: "beast_hunter", level: 3 }], summary: "罠が1つ増え、罠が強くなる", passive: "wild" },
];

// 魔道士は docs/design/skills-05-mage.md の「ツリー全体」のとおり（Lv28 までの11スキル）。
// 火球は skill1、瞬間移動は skill2（今までの保存データと同じ id）。魔力弾は通常攻撃と同じ名前のスキル
const MAGE: readonly SkillNodeDef[] = [
  { id: "attack", name: "魔力弾", kind: "attack", group: BASIC, unlockLevel: 1, requires: [], summary: "通常攻撃が強くなる" },
  { id: "skill1", name: "火球", kind: "active", group: "元素の流れ", unlockLevel: 8, requires: [{ id: "attack", level: 2 }], summary: "火の玉を放ち、当たった場所で爆発する", impl: 1 },
  { id: "skill2", name: "瞬間移動", kind: "active", group: BASIC, unlockLevel: 3, requires: [{ id: "attack", level: 2 }], summary: "向いている方へ瞬時に移動する", impl: 2 },
  { id: "arcane_mastery", name: "魔導の心得", kind: "passive", group: BASIC, unlockLevel: 5, requires: [], summary: "魔法の威力が上がる", passive: "attack" },
  { id: "element_theory", name: "元素の理", kind: "passive", group: "元素の流れ", unlockLevel: 12, requires: [{ id: "skill1", level: 2 }], summary: "属性魔法のダメージが上がる", passive: "elementPower" },
  { id: "water_lance", name: "水槍", kind: "active", group: "元素の流れ", unlockLevel: 18, requires: [{ id: "skill1", level: 3 }], summary: "前方の線に水の槍を放ち、敵の動きを遅くする", ext: "water_lance" },
  { id: "castcut", name: "詠唱短縮", kind: "passive", group: "元素の流れ", unlockLevel: 28, requires: [{ id: "element_theory", level: 3 }], summary: "魔法の溜めが短くなる", passive: "castcut" },
  { id: "fire_spirit", name: "火の小精霊", kind: "active", group: "召喚の流れ", unlockLevel: 8, requires: [{ id: "attack", level: 2 }], summary: "火の精霊を呼ぶ。近くの敵を自動で攻撃する", ext: "fire_spirit" },
  { id: "spirit_bond", name: "精霊との絆", kind: "passive", group: "召喚の流れ", unlockLevel: 12, requires: [{ id: "fire_spirit", level: 2 }], summary: "精霊の攻撃力と、いる時間が上がる", passive: "bond" },
  { id: "earth_spirit", name: "地の守護精霊", kind: "active", group: "召喚の流れ", unlockLevel: 18, requires: [{ id: "fire_spirit", level: 3 }], summary: "敵の狙いを引きつけ、ダメージを代わりに受ける", ext: "earth_spirit" },
  { id: "spirit_attune", name: "精霊同調", kind: "passive", group: "召喚の流れ", unlockLevel: 28, requires: [{ id: "spirit_bond", level: 3 }], summary: "精霊がいる間、受けるダメージが減りMPが早く戻る", passive: "attune" },
];

// 聖職者は docs/design/skills-06-cleric.md の「ツリー全体」のとおり（Lv28 までの11スキル）。
// 癒しの調べは skill1、戦いの行進曲は skill2（今までの保存データと同じ id）。音撃は通常攻撃と同じ名前のスキル
const CLERIC: readonly SkillNodeDef[] = [
  { id: "attack", name: "音撃", kind: "attack", group: BASIC, unlockLevel: 1, requires: [], summary: "通常攻撃が強くなる" },
  { id: "skill1", name: "癒しの調べ", kind: "active", group: BASIC, unlockLevel: 3, requires: [{ id: "attack", level: 2 }], summary: "自分と近くの仲間のHPを回復する", impl: 1 },
  { id: "instrument_mastery", name: "楽器の心得", kind: "passive", group: BASIC, unlockLevel: 5, requires: [], summary: "演奏の回復・強化・ダメージが上がる", passive: "instrument" },
  { id: "blessing_song", name: "祝福の歌", kind: "active", group: "癒しの流れ", unlockLevel: 8, requires: [{ id: "attack", level: 2 }], summary: "しばらくのあいだ、自分と仲間のHPを少しずつ回復する", ext: "blessing_song" },
  { id: "mercy", name: "慈愛", kind: "passive", group: "癒しの流れ", unlockLevel: 12, requires: [{ id: "blessing_song", level: 2 }], summary: "回復量が上がる", passive: "mercy" },
  { id: "purify", name: "浄化の旋律", kind: "active", group: "癒しの流れ", unlockLevel: 18, requires: [{ id: "blessing_song", level: 3 }], summary: "自分と仲間の毒を治し、しばらく毒にかからない", ext: "purify" },
  { id: "holy_grace", name: "聖なる加護", kind: "passive", group: "癒しの流れ", unlockLevel: 28, requires: [{ id: "mercy", level: 3 }], summary: "回復した相手の防御が短時間上がる", passive: "grace" },
  { id: "skill2", name: "戦いの行進曲", kind: "active", group: "鼓舞の流れ", unlockLevel: 8, requires: [{ id: "attack", level: 2 }], summary: "自分と仲間の攻撃力を上げる", impl: 2 },
  { id: "resonance", name: "響きの心得", kind: "passive", group: "鼓舞の流れ", unlockLevel: 12, requires: [{ id: "skill2", level: 2 }], summary: "演奏の届く範囲が広がる", passive: "resonance" },
  { id: "discord", name: "不協和音", kind: "active", group: "鼓舞の流れ", unlockLevel: 18, requires: [{ id: "skill2", level: 3 }], summary: "周りの敵の攻撃と防御を下げ、小ダメージを与える", ext: "discord" },
  { id: "melody_chain", name: "旋律の連鎖", kind: "passive", group: "鼓舞の流れ", unlockLevel: 28, requires: [{ id: "resonance", level: 3 }], summary: "演奏を続けると、効果時間が延びる", passive: "chain" },
];

export const SKILL_TREES: Record<JobId, readonly SkillNodeDef[]> = {
  swordsman: SWORDSMAN,
  mage: MAGE,
  gladiator: GLADIATOR,
  thief: THIEF,
  hunter: HUNTER,
  cleric: CLERIC,
};

/** その職業のスキル1つの決まり（知らない id なら undefined） */
export function skillNode(job: JobId, id: string): SkillNodeDef | undefined {
  return SKILL_TREES[job].find((n) => n.id === id);
}

/** 古い保存データ（スキルツリーより前）の人に、今あるスキルを覚えさせる順番（ポイントが足りるところまで） */
export const LEGACY_LEARN_ORDER: Record<JobId, readonly string[]> = {
  swordsman: ["slash", "slash", "thrust"],
  mage: ["attack", "attack", "skill2", "skill1"],
  gladiator: ["skill1", "skill1", "skill2"],
  thief: ["skill1", "skill2"],
  hunter: ["skill1", "skill2"],
  cleric: ["attack", "attack", "skill1", "skill2"],
};
