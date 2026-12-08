// 魔道士のスキル（精霊）のあいだ持っておく状態。保存しない

import { SPIRIT_BIT_EARTH, SPIRIT_BIT_FIRE } from "@mmorpg/shared";

/** 呼び出している精霊1体（持ち主のそばにいる） */
export interface SpiritState {
  kind: "fire" | "earth";
  /** 残り時間（秒）。0 になると消える */
  left: number;
  /** 威力の倍率（スキルレベル・精霊との絆） */
  scale: number;
  /** 火：次に攻撃するまで／地：次に敵の狙いを引きつけるまでの時間（秒） */
  timer: number;
  /** 地の守護精霊の HP（0 になると消える）。火の小精霊は 0 */
  hp: number;
}

export interface MageState {
  spirits: SpiritState[];
}

export function createMageState(): MageState {
  return { spirits: [] };
}

/** 呼んでいる精霊を、配信用のビットにまとめる */
export function spiritBits(m: MageState): number {
  let bits = 0;
  for (const s of m.spirits) bits |= s.kind === "fire" ? SPIRIT_BIT_FIRE : SPIRIT_BIT_EARTH;
  return bits;
}
