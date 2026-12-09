// 聖職者のスキルツリーのスキルの数値（仮の値）。動きは shared/treeSkills.ts、判定と回復・強化は server

/** 祝福の歌：自分と近くの仲間を、BLESSING_SEC 秒のあいだ BLESSING_TICK_SEC ごとに回復する（1回 = 最大HP × RATIO ＋ 攻撃力 × ATTACK_RATIO） */
export const BLESSING_MP_COST = 10;
export const BLESSING_COOLDOWN = 20;
export const BLESSING_SEC = 10;
export const BLESSING_TICK_SEC = 1;
export const BLESSING_HEAL_MAX_HP_RATIO = 0.04;
export const BLESSING_HEAL_ATTACK_RATIO = 0.2;

/** 浄化の旋律：自分と近くの仲間の毒を治し、PURIFY_IMMUNE_SEC 秒のあいだ毒にかからない */
export const PURIFY_MP_COST = 8;
export const PURIFY_COOLDOWN = 18;
export const PURIFY_IMMUNE_SEC = 10;
export const PURIFY_IMMUNE_SEC_PER_LEVEL = 2;

/** 不協和音：周りの敵の攻撃力と防御力を DISCORD_DOWN 下げ（スキルレベルごとに増える）、小ダメージを与える */
export const DISCORD_MP_COST = 10;
export const DISCORD_COOLDOWN = 18;
export const DISCORD_RADIUS = 7;
export const DISCORD_POWER = 2.5;
export const DISCORD_SEC = 10;
export const DISCORD_DOWN = 0.2;
export const DISCORD_DOWN_PER_LEVEL = 0.03;
export const DISCORD_DOWN_MAX = 0.5;

/** 楽器の心得：回復量・強化量・ダメージが上がる割合 */
export const INSTRUMENT_PER_LEVEL = 0.08;
/** 慈愛：回復量が上がる割合 */
export const MERCY_PER_LEVEL = 0.1;
/** 響きの心得：演奏の届く範囲が広がる割合 */
export const RESONANCE_PER_LEVEL = 0.15;
/** 聖なる加護：回復した相手の防御力が上がる割合と、その時間（秒） */
export const GRACE_DEFENSE_PER_LEVEL = 0.08;
export const GRACE_SEC = 8;
/** 旋律の連鎖：CHAIN_WINDOW_SEC 秒以内に演奏を続けるたび（CHAIN_MAX_STACKS 回まで）、効果時間がこの割合ずつ延びる */
export const CHAIN_PER_LEVEL = 0.05;
export const CHAIN_WINDOW_SEC = 8;
export const CHAIN_MAX_STACKS = 3;
