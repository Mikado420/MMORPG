// 職業の強さをそろえる測定（E9）の決まり。数値は仮。測定は server/src/balance.test.ts

import type { EnemyKind } from "./enemyDefs.js";
import type { JobId } from "./save.js";

/** 測る相手：段階ごとの敵のレベル（Lv10・Lv20・Lv30・Lv35）。攻撃しない・無属性・HPを段階ごとに決めた値にして、与えるダメージだけを比べる */
export const BALANCE_TEST_ENEMY: { kind: EnemyKind; levels: readonly number[]; hp: readonly number[] } = {
  kind: "slime",
  levels: [10, 20, 30, 30, 35],
  // L3：全部の敵の HP を ENEMY_HP_MULT 倍にし、スキルが強くなったぶん測る戦いが長くなるよう、段階ごとに決め直した（旧：1500・4000・7500・8500・10000）
  hp: [4950, 9600, 15000, 17000, 21500],
};

/**
 * 段階ごとの装備。キャラのレベルは敵と同じにし、武器は WEAPON_LINES の何番目か（1 銅 / 3 角飾り / 4 王胞子 / 6 守護神の角）と
 * 品質★・強化 + を、どの職業も同じ段階で着けたものとして比べる
 */
export const BALANCE_GEAR_TIERS: readonly { weaponStage: number; quality: number }[] = [
  { weaponStage: 1, quality: 2 },
  { weaponStage: 3, quality: 3 },
  { weaponStage: 4, quality: 4 },
  { weaponStage: 5, quality: 4 },
  { weaponStage: 6, quality: 4 },
];

/** 測る強化の段階（+0 と +5） */
export const BALANCE_PLUS_LEVELS: readonly number[] = [0, 5];

/**
 * 職業ごとの代表的な振り方（設計資料の「型の例」から1つ）。skills は枠に入れる順（1〜4 キー）、
 * raise は上げる順（[スキルの id, 目標のレベル]。ポイントが足りなくなるまで上から順に上げる）、
 * press は測るときに押す枠（移動だけの技は押さない。空なら通常攻撃だけ）
 */
export const BALANCE_BUILDS: Record<JobId, { name: string; raise: readonly (readonly [string, number])[]; press: readonly number[] }> = {
  swordsman: {
    name: "魔法剣型",
    raise: [["slash", 5], ["flame_blade", 3], ["mana_slash", 5], ["sword_mastery", 3], ["thrust", 3], ["mana_cycle", 3], ["element_lore", 3]],
    press: [1, 2, 3],
  },
  gladiator: {
    name: "狂戦型",
    raise: [["skill1", 5], ["blood_surge", 3], ["whirlwind", 5], ["greatsword_mastery", 3], ["berserker_body", 3], ["vampiric", 3]],
    press: [1, 2, 3],
  },
  thief: {
    name: "暗殺型",
    raise: [["skill1", 5], ["stealth", 3], ["poison_blade", 5], ["dual_mastery", 3], ["backstab", 3], ["shadow_lore", 3]],
    // 2番（隠密）は押さない：姿を消す構えは攻撃ではなく、測りの間に押し続けると攻撃が遅れる
    press: [1, 3],
  },
  hunter: {
    name: "狙撃型",
    raise: [["skill1", 5], ["aimed_shot", 5], ["weak_shot", 5], ["bow_mastery", 3], ["eagle_eye", 3], ["focus", 3]],
    press: [1, 2, 3],
  },
  mage: {
    name: "元素型",
    raise: [["attack", 3], ["skill1", 5], ["water_lance", 5], ["arcane_mastery", 3], ["element_theory", 3], ["castcut", 3]],
    press: [1, 2],
  },
  cleric: {
    name: "鼓舞型",
    raise: [["attack", 5], ["skill2", 3], ["discord", 3], ["instrument_mastery", 3], ["resonance", 3]],
    press: [],
  },
};

/** いちばん速い職業といちばん遅い職業（聖職者は除く）の、倒すまでの時間の差の上限（倍） */
export const BALANCE_MAX_RATIO = 2;

/** 極端な振り方（ポイントを全部1つに振る。職業に合わない振り方も含む）でも、おすすめ振りの何倍以内の時間で倒せるか */
export const BALANCE_EXTREME_MAX_RATIO = 5;

/** 「スキルも使う」が「通常攻撃だけ」より何倍速く倒せるか（聖職者は除く）：1回ごとの下限と上限、全部の平均の範囲 */
export const BALANCE_SKILL_SPEEDUP_MIN = 1.5;
export const BALANCE_SKILL_SPEEDUP_MAX = 3;
export const BALANCE_SKILL_SPEEDUP_MEAN: readonly [number, number] = [1.7, 2.4];
