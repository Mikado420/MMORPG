// 魔道士のスキルツリーのスキルの数値（仮の値）。動きは shared/treeSkills.ts、判定とダメージは server

/** 水槍：前方の細い線の上の敵すべてに水属性のダメージ（貫通）。当たった敵は WATER_LANCE_SLOW_SEC 秒、動きが WATER_LANCE_SLOW_MULT 倍の速さになる */
export const WATER_LANCE_MP_COST = 10;
export const WATER_LANCE_COOLDOWN = 7;
export const WATER_LANCE_POWER = 3.4;
export const WATER_LANCE_RANGE = 13;
export const WATER_LANCE_WIDTH = 1;
export const WATER_LANCE_SLOW_SEC = 4;
export const WATER_LANCE_SLOW_MULT = 0.5;

/** 火の小精霊：FIRE_SPIRIT_SEC 秒（スキルレベルごとに増える）、周りの敵を FIRE_SPIRIT_INTERVAL 秒ごとに火属性で攻撃する */
export const FIRE_SPIRIT_MP_COST = 12;
export const FIRE_SPIRIT_COOLDOWN = 20;
export const FIRE_SPIRIT_SEC = 16;
export const FIRE_SPIRIT_SEC_PER_LEVEL = 2;
export const FIRE_SPIRIT_POWER = 0.8;
export const FIRE_SPIRIT_INTERVAL = 1.2;
export const FIRE_SPIRIT_RANGE = 9;

/** 地の守護精霊：EARTH_SPIRIT_SEC 秒、周りの敵の狙いを自分に向け（EARTH_SPIRIT_TAUNT_INTERVAL 秒ごと）、受けるダメージを代わりに受ける（精霊の HP は最大 HP の割合） */
export const EARTH_SPIRIT_MP_COST = 14;
export const EARTH_SPIRIT_COOLDOWN = 25;
export const EARTH_SPIRIT_SEC = 14;
export const EARTH_SPIRIT_SEC_PER_LEVEL = 2;
export const EARTH_SPIRIT_HP_RATIO = 0.6;
export const EARTH_SPIRIT_HP_RATIO_PER_LEVEL = 0.1;
export const EARTH_SPIRIT_TAUNT_RADIUS = 8;
export const EARTH_SPIRIT_TAUNT_INTERVAL = 1.5;

/** 精霊の見た目の種類（server が配る spirit の値。ビット：1 火、2 地） */
export const SPIRIT_BIT_FIRE = 1;
export const SPIRIT_BIT_EARTH = 2;

/** 詠唱短縮：魔法の溜め（通常攻撃のあいだの時間）が縮む割合（待ち時間の上限は CASTCUT_MAX） */
export const CASTCUT_PER_LEVEL = 0.08;
export const CASTCUT_MAX = 0.5;
/** 精霊との絆：精霊の攻撃力と、呼び出している時間が上がる割合 */
export const BOND_PER_LEVEL = 0.1;
/** 精霊同調：精霊がいる間、受けるダメージが減る割合と、MP が回復する速さ（1秒あたり。減る割合1につき） */
export const ATTUNE_REDUCE_PER_LEVEL = 0.08;
export const ATTUNE_MP_PER_SEC_PER_UNIT = 25;
