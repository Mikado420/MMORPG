// スキルツリーの新しいスキル（挑発・受け流しなど）のあいだ持っておく状態。保存しない

import { createClericState, type ClericState } from "./treeClericState.js";
import { createMageState, type MageState } from "./treeMageState.js";
import { createRogueState, type RogueState } from "./treeRogueState.js";

/** 1人ぶんの、スキルの待ち時間と効き目の残り時間 */
export interface TreeSkillState {
  /** スキルの id → 次に使えるまでの残り時間（秒） */
  cd: Record<string, number>;
  /** 挑発の構え：受けるダメージが減る残り時間（秒）と、その倍率 */
  tauntLeft: number;
  tauntMult: number;
  /** 受け流しの構えの残り時間（秒）と、スキルレベル */
  parryLeft: number;
  parryLevel: number;
  /** 炎刃付与の残り時間（秒）と、スキルレベルでの威力の倍率 */
  flameLeft: number;
  flameScale: number;
  /** 血の昂ぶりの残り時間（秒）と、スキルレベル */
  surgeLeft: number;
  surgeLevel: number;
  /** 見切り：回避のあと攻撃力が上がっている残り時間（秒） */
  foresightLeft: number;
  /** 旋風斬り：まだ斬っていない回数・次に斬るまでの時間（秒）・威力の倍率 */
  whirlHitsLeft: number;
  whirlTimer: number;
  whirlScale: number;
  /** 盗賊・狩人のスキルの状態 */
  rogue: RogueState;
  /** 魔道士（精霊）・聖職者のスキルの状態 */
  mage: MageState;
  cleric: ClericState;
}

export function createTreeSkillState(): TreeSkillState {
  return {
    cd: {},
    tauntLeft: 0,
    tauntMult: 1,
    parryLeft: 0,
    parryLevel: 1,
    flameLeft: 0,
    flameScale: 1,
    surgeLeft: 0,
    surgeLevel: 1,
    foresightLeft: 0,
    whirlHitsLeft: 0,
    whirlTimer: 0,
    whirlScale: 1,
    rogue: createRogueState(),
    mage: createMageState(),
    cleric: createClericState(),
  };
}

/** 職業を変えたり倒れたりしたときに、効き目を全部消す */
export function clearTreeSkillState(t: TreeSkillState): void {
  Object.assign(t, createTreeSkillState());
}
