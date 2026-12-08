// スキルツリーの数値（仮の値）。しくみは shared/skillTree.ts、ツリーの中身は shared/skillTrees.ts

/** アクティブのスキル枠の数（PC は 1〜4 キー、スマホは攻撃ボタンのまわりのボタン） */
export const SKILL_SLOT_COUNT = 4;
/** スキルレベルの上限（アクティブ・通常攻撃と同じ名前のスキル／パッシブ） */
export const SKILL_ACTIVE_MAX_LEVEL = 5;
export const SKILL_PASSIVE_MAX_LEVEL = 3;
/** スキルポイントをもらい始めるレベルと、1レベルごとにもらえるポイント（Lv2 から1ずつ。Lv35 で34） */
export const SKILL_POINT_START_LEVEL = 2;
export const SKILL_POINTS_PER_LEVEL = 1;
/** スキルレベルが1上がるごとに、威力（攻撃力の倍率）に足す割合（Lv1 で ×1、Lv5 で ×1.4） */
export const SKILL_POWER_PER_LEVEL = 0.1;
/** 振り直しの値段：今のレベル × これ（ゴールド） */
export const SKILL_RESET_GOLD_PER_LEVEL = 20;
/** パッシブ：スキルレベル1ごとに、基本の強さに足す割合 */
export const PASSIVE_ATTACK_PER_LEVEL = 0.04;
export const PASSIVE_DEFENSE_PER_LEVEL = 0.06;
export const PASSIVE_MAX_HP_PER_LEVEL = 0.05;
