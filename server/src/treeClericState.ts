// 聖職者のスキル（祝福の歌・浄化の旋律・不協和音・演奏の連鎖）のあいだ持っておく状態。保存しない。
// 回復や強化を受ける人の sim.tree に入る（かけた聖職者のものではない）

export interface ClericState {
  /** 祝福の歌で回復し続ける残り時間（秒）・次に回復するまで（秒）・1回の回復量・かけた人の id */
  regenLeft: number;
  regenTimer: number;
  regenAmount: number;
  regenOwner: string;
  /** 聖なる加護：防御力が上がる残り時間（秒）と、上がる割合 */
  graceLeft: number;
  graceDefense: number;
  /** 毒にかからない残り時間（秒） */
  immuneLeft: number;
  /** 戦いの行進曲の強化量の倍率（楽器の心得。1 が基本） */
  marchBoost: number;
  /** 旋律の連鎖：続けて演奏した回数と、残り時間（秒。0 でとぎれる） */
  chainStacks: number;
  chainLeft: number;
}

export function createClericState(): ClericState {
  return {
    regenLeft: 0,
    regenTimer: 0,
    regenAmount: 0,
    regenOwner: "",
    graceLeft: 0,
    graceDefense: 0,
    immuneLeft: 0,
    marchBoost: 1,
    chainStacks: 0,
    chainLeft: 0,
  };
}
