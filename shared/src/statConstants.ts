// ステータス（筋力・器用・敏捷・知力・体力）の数値。効果の計算は shared/src/stats.ts、判定は server

import { SKILL_RESET_GOLD_PER_LEVEL } from "./skillConstants.js";

/** Lv2 から、1レベル上がるごとにもらえるポイント（職業ごとに別） */
export const STAT_POINTS_PER_LEVEL = 3;

/** 筋力・器用・知力 1 ポイントで、それぞれの攻撃（と回復）が強くなる割合 */
export const STAT_POWER_PER_POINT = 0.015;

/** 器用 1 ポイントで上がる会心率と、その上限（会心のダメージの倍率は CRIT_BASE_MULT。スキルの会心と同じ） */
export const STAT_CRIT_PER_POINT = 0.003;
export const STAT_CRIT_MAX = 0.3;

/** 敏捷 1 ポイントで上がる通常攻撃の速さと、その上限（0.25 ＝ 待ち時間が 1/1.25） */
export const STAT_SPEED_PER_POINT = 0.005;
export const STAT_SPEED_MAX = 0.25;

/** 敏捷 1 ポイントで上がる、敵の攻撃を避ける率と、その上限 */
export const STAT_EVADE_PER_POINT = 0.002;
export const STAT_EVADE_MAX = 0.2;

/** 知力 1 ポイントで増える最大 MP */
export const STAT_MP_PER_POINT = 2;

/** 体力 1 ポイントで増える最大 HP と防御の割合 */
export const STAT_HP_PER_POINT = 0.015;
export const STAT_DEFENSE_PER_POINT = 0.01;

/** ステータスの振り直しの値段（今のレベル × この値。スキルと同じ） */
export const STAT_RESET_GOLD_PER_LEVEL = SKILL_RESET_GOLD_PER_LEVEL;
