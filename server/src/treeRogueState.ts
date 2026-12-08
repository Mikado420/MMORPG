// 盗賊・狩人のスキルのあいだ持っておく状態。保存しない

/** 置いた罠1つ */
export interface TrapState {
  x: number;
  z: number;
  /** 威力の倍率（スキルレベル・野生の勘） */
  scale: number;
  /** 残り時間（秒） */
  left: number;
}

export interface RogueState {
  /** 隠密の残り時間（秒）。0 より大きいあいだ、敵に狙われない */
  stealthLeft: number;
  /** 隠密の最初の攻撃の倍率（スキルレベルで上がる） */
  stealthStrike: number;
  /** 隠密を解いたあと、大ダメージが乗る残り時間（秒）と倍率 */
  strikeLeft: number;
  strikeMult: number;
  /** 毒刃の残り時間（秒）と、威力の倍率 */
  poisonBladeLeft: number;
  poisonBladeScale: number;
  /** 円舞：まだ斬っていない回数・次に斬るまでの時間（秒）・威力の倍率 */
  danceHitsLeft: number;
  danceTimer: number;
  danceScale: number;
  /** 舞の拍子：たまっている段数と、消えるまでの時間（秒） */
  rhythmStacks: number;
  rhythmLeft: number;
  /** 軽業：回避のあと通常攻撃が速くなっている残り時間（秒） */
  agilityLeft: number;
  /** 集中：じっとしている時間（秒）と、前の位置 */
  stillSec: number;
  lastX: number;
  lastZ: number;
  traps: TrapState[];
}

export function createRogueState(): RogueState {
  return {
    stealthLeft: 0,
    stealthStrike: 1,
    strikeLeft: 0,
    strikeMult: 1,
    poisonBladeLeft: 0,
    poisonBladeScale: 1,
    danceHitsLeft: 0,
    danceTimer: 0,
    danceScale: 1,
    rhythmStacks: 0,
    rhythmLeft: 0,
    agilityLeft: 0,
    stillSec: 0,
    lastX: 0,
    lastZ: 0,
    traps: [],
  };
}
