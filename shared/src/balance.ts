// 職業の強さをそろえる測定（E9）の決まり。数値は仮。測定は server/src/balance.test.ts

import type { EnemyKind } from "./enemyDefs.js";

/** 測る相手：段階ごとの敵のレベル（Lv10・Lv20・Lv30）。攻撃しない・無属性にして、与えるダメージだけを比べる */
export const BALANCE_TEST_ENEMY: { kind: EnemyKind; levels: readonly number[] } = { kind: "slime", levels: [10, 20, 30] };

/**
 * 段階ごとの装備（初期武器の品質★と強化 +）。プレイヤーの強さはレベルでは変わらず装備で決まるので、
 * 敵のレベルに見合う装備を、どの職業も同じ段階で着けたものとして比べる
 */
export const BALANCE_GEAR_TIERS: readonly { quality: number; plus: number }[] = [
  { quality: 2, plus: 2 },
  { quality: 3, plus: 5 },
  { quality: 4, plus: 8 },
];

/** いちばん速い職業といちばん遅い職業（聖職者は除く）の、倒すまでの時間の差の上限（倍） */
export const BALANCE_MAX_RATIO = 2;
