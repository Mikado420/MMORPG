// 剣士・剣闘士のスキルツリーのスキルの数値（仮の値）。動きは shared/treeSkills.ts、判定とダメージは server

/** 挑発の構え：周りの敵の狙いを自分に向け、PROVOKE_SEC 秒のあいだ受けるダメージを減らす（スキルレベルごとに少しずつ減る） */
export const PROVOKE_COOLDOWN = 12;
export const PROVOKE_RADIUS = 8;
export const PROVOKE_POWER = 0.5;
export const PROVOKE_SEC = 6;
export const PROVOKE_DAMAGE_TAKEN_MULT = 0.7;
export const PROVOKE_DAMAGE_TAKEN_PER_LEVEL = 0.04;

/** 受け流し：PARRY_SEC 秒の構えのあいだに受けた最初の攻撃を防ぎ、その敵に反撃する（威力はスキルレベルで大きく伸びる） */
export const PARRY_COOLDOWN = 8;
export const PARRY_SEC = 1.5;
export const PARRY_COUNTER_POWER = 2.4;
export const PARRY_COUNTER_PER_LEVEL = 0.35;

/** 炎刃付与：FLAME_SEC 秒のあいだ、通常攻撃が当たった敵に火属性の追加ダメージ（攻撃力の倍率） */
export const FLAME_MP_COST = 12;
export const FLAME_COOLDOWN = 20;
export const FLAME_SEC = 25;
export const FLAME_BONUS_POWER = 0.5;

/** 魔力斬：前へ細長く斬撃を飛ばし、通り道の敵すべてに当てる（貫通） */
export const MANA_SLASH_MP_COST = 10;
export const MANA_SLASH_COOLDOWN = 4;
export const MANA_SLASH_POWER = 1.3;
export const MANA_SLASH_RANGE = 9;
export const MANA_SLASH_ARC_DEG = 26;

/** 血の昂ぶり：最大HPの割合を消費し（HPは1より下がらない）、SURGE_SEC 秒のあいだ攻撃力が上がり、通常攻撃が速く、火属性になる */
export const SURGE_HP_COST_RATIO = 0.1;
export const SURGE_COOLDOWN = 25;
export const SURGE_SEC = 12;
export const SURGE_ATTACK_MULT = 1.2;
export const SURGE_ATTACK_PER_LEVEL = 0.04;
/** 通常攻撃の待ち時間にかける倍率（小さいほど速い） */
export const SURGE_ATTACK_COOLDOWN_MULT = 0.75;

/** 旋風斬り：その場で回転し、周囲を WHIRL_HITS 回、WHIRL_HIT_INTERVAL 秒おきに斬る */
export const WHIRL_MP_COST = 10;
export const WHIRL_COOLDOWN = 8;
export const WHIRL_POWER = 0.8;
export const WHIRL_RANGE = 3.2;
export const WHIRL_HITS = 4;
export const WHIRL_HIT_INTERVAL = 0.2;

/** 溜め斬り：長押しで溜める（段階 0〜2）。離すと前方の扇形を斬る。段階ごとに威力が上がる */
export const CHARGE_MP_COST = 8;
export const CHARGE_COOLDOWN = 5;
export const CHARGE_RANGE = 3.6;
export const CHARGE_ARC_DEG = 100;
export const CHARGE_POWERS: readonly number[] = [1.6, 2.6, 3.8];
/** 溜めの1段階に必要な長押しの時間（秒） */
export const CHARGE_STAGE_SEC = 0.6;
export const CHARGE_MAX_STAGE = 2;

/** 兜割り：近くの単体に、防御力の一部を無視する重い一撃 */
export const SKULL_MP_COST = 12;
export const SKULL_COOLDOWN = 9;
export const SKULL_POWER = 3.2;
export const SKULL_RANGE = 3.4;
export const SKULL_ARC_DEG = 70;
export const SKULL_DEFENSE_IGNORE = 0.5;

/** パッシブ（スキルレベル1ごとの効き目） */
/** 不屈：HP が UNYIELDING_HP_RATIO 以下のとき、防御力が上がる割合 */
export const UNYIELDING_HP_RATIO = 0.5;
export const UNYIELDING_DEFENSE_PER_LEVEL = 0.15;
/** 魔力循環：MP の回復速度が上がる割合 */
export const MANA_CYCLE_REGEN_PER_LEVEL = 0.2;
/** 属性の理：属性のある攻撃のダメージが上がる割合 */
export const ELEMENT_LORE_PER_LEVEL = 0.08;
/** 狂戦の体：HP が減るほど攻撃力が上がる（HP が空に近いとき最大でこの割合） */
export const BERSERK_ATTACK_PER_LEVEL = 0.1;
/** 吸血の刃：与えたダメージのうち HP として回復する割合 */
export const VAMPIRIC_RATIO_PER_LEVEL = 0.04;
/** 見切り：回避が終わってから FORESIGHT_SEC 秒のあいだ、攻撃力が上がる割合 */
export const FORESIGHT_SEC = 2.5;
export const FORESIGHT_ATTACK_PER_LEVEL = 0.1;
/** 会心の極み：溜め斬りの会心率と、会心のダメージ倍率の上がり方 */
export const CRIT_BASE_MULT = 1.5;
export const CRIT_CHANCE_PER_LEVEL = 0.1;
export const CRIT_MULT_PER_LEVEL = 0.15;
