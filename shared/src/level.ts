// レベルと経験値の計算。経験値を与えるのは server

import { LEVEL_EXP_BASE, LEVEL_EXP_GROWTH, LEVEL_HP_GROWTH, MAX_LEVEL } from "./constants.js";

/** そのレベルから次のレベルに上がるのに必要な経験値。最大レベルでは 0 */
export function expToNext(level: number): number {
  if (level >= MAX_LEVEL) return 0;
  return Math.round(LEVEL_EXP_BASE * level ** LEVEL_EXP_GROWTH);
}

/** レベルと、今のレベルでたまっている経験値 */
export interface LevelState {
  level: number;
  exp: number;
}

/** 経験値を足す（state を書き換える）。上がったレベルの数を返す。最大レベルでは経験値はたまらない */
export function gainExp(state: LevelState, amount: number): number {
  if (state.level >= MAX_LEVEL) {
    state.exp = 0;
    return 0;
  }
  let ups = 0;
  state.exp += Math.max(0, Math.floor(amount));
  while (state.level < MAX_LEVEL && state.exp >= expToNext(state.level)) {
    state.exp -= expToNext(state.level);
    state.level++;
    ups++;
  }
  if (state.level >= MAX_LEVEL) state.exp = 0;
  return ups;
}

/** そのレベルの、基本の最大HPにかける倍率。Lv1 が 1 倍（攻撃・防御はレベルでは伸びない。ステータスで上げる） */
export function levelHpScale(level: number): number {
  const lv = Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
  return 1 + (LEVEL_HP_GROWTH * (lv - 1)) / (MAX_LEVEL - 1);
}
