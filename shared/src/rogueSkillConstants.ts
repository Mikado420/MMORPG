// 盗賊・狩人のスキルツリーのスキルの数値（仮の値）。動きは shared/treeSkills.ts、判定とダメージは server

/** 隠密：STEALTH_SEC 秒、敵に狙われない。最初の攻撃（STEALTH_STRIKE_SEC 秒のあいだ）は大ダメージ。攻撃すると解ける */
export const STEALTH_COOLDOWN = 18;
export const STEALTH_SEC = 6;
export const STEALTH_SEC_PER_LEVEL = 0.5;
export const STEALTH_STRIKE_MULT = 2;
export const STEALTH_STRIKE_PER_LEVEL = 0.2;
export const STEALTH_STRIKE_SEC = 0.6;

/** 毒刃：POISON_BLADE_SEC 秒のあいだ、当てた敵を毒にする（毒は POISON_SEC 秒、POISON_TICK_SEC ごとに防御を無視して削る） */
export const POISON_BLADE_MP_COST = 10;
export const POISON_BLADE_COOLDOWN = 25;
export const POISON_BLADE_SEC = 20;
export const ENEMY_POISON_SEC = 6;
export const ENEMY_POISON_TICK_SEC = 1;
export const ENEMY_POISON_POWER = 0.3;

/** 円舞：その場で回転して周囲を DANCE_HITS 回斬る（風属性） */
export const DANCE_MP_COST = 6;
export const DANCE_COOLDOWN = 6;
export const DANCE_POWER = 1.8;
export const DANCE_RANGE = 3;
export const DANCE_HITS = 4;
export const DANCE_HIT_INTERVAL = 0.15;

/** 疾風斬：前へ GALE_DISTANCE 駆け抜け、通り道（幅 GALE_WIDTH）の敵すべてに風属性のダメージ */
export const GALE_MP_COST = 8;
export const GALE_COOLDOWN = 7;
export const GALE_POWER = 6.2;
export const GALE_DISTANCE = 6;
export const GALE_WIDTH = 1.4;

/** 狙い撃ち：長押しで溜めて放つ（段階 0〜2 は溜め斬りと同じ時間）。細い線の上で一番近い1体に当たる */
export const AIMED_MP_COST = 6;
export const AIMED_COOLDOWN = 6;
export const AIMED_RANGE = 22;
export const AIMED_ARC_DEG = 6;
export const AIMED_POWERS: readonly number[] = [3.9, 6.5, 8.5];

/** 弱点射抜き：弱点に当たると会心が確定する（弱点がない敵には、ふつうの強い一矢） */
export const WEAK_SHOT_MP_COST = 8;
export const WEAK_SHOT_COOLDOWN = 8;
export const WEAK_SHOT_RANGE = 22;
export const WEAK_SHOT_POWER = 3.9;
export const WEAK_CRIT_MULT = 1.5;

/** 拡散射撃：扇形に SPREAD_ARROWS 本の矢を放つ。1本ずつが当たった敵に当たる */
export const SPREAD_MP_COST = 10;
export const SPREAD_COOLDOWN = 6;
export const SPREAD_POWER = 2.6;
export const SPREAD_RANGE = 10;
export const SPREAD_ARROWS = 5;
export const SPREAD_STEP_DEG = 14;
export const SPREAD_ARROW_ARC_DEG = 6;

/** 設置罠：足元に置く（TRAP_MAX 個まで。多いと古いものが消える）。敵が踏むと TRAP_ROOT_SEC 秒動けなくなり、地属性のダメージ */
export const TRAP_MP_COST = 8;
export const TRAP_COOLDOWN = 4;
export const TRAP_MAX = 2;
export const TRAP_LIFE_SEC = 90;
export const TRAP_RADIUS = 1.2;
export const TRAP_POWER = 3.5;
export const TRAP_ROOT_SEC = 3;

/** パッシブ（スキルレベル1ごとの効き目） */
/** 急所狙い：背後からの攻撃の会心率と、背後とみなす敵の後ろの角度（度） */
export const BACKSTAB_CRIT_PER_LEVEL = 0.12;
export const BACKSTAB_ARC_DEG = 140;
/** 影の心得：隠密が延びる時間（秒） */
export const SHADOW_SEC_PER_LEVEL = 1;
/** 舞の拍子：スキルを使うたびに増える（最大 RHYTHM_MAX 段）。攻撃力が段ごとにこの割合で上がり、RHYTHM_SEC 秒使わないと消える */
export const RHYTHM_ATTACK_PER_LEVEL = 0.02;
export const RHYTHM_MAX = 5;
export const RHYTHM_SEC = 5;
/** 軽業：回避のあと AGILITY_SEC 秒のあいだ、通常攻撃の待ち時間が縮む割合 */
export const AGILITY_SEC = 2;
export const AGILITY_SPEED_PER_LEVEL = 0.1;
/** 鷹の目：射程が伸びる割合（スキルレベルごと）。遠い敵ほどダメージが上がる（10m ごとにこの割合） */
export const EAGLE_PER_LEVEL = 0.05;
export const EAGLE_DIST_UNIT = 10;
/** 集中：じっとしている間、会心率が上がる（FOCUS_FULL_SEC 秒で最大。動くと戻る） */
export const FOCUS_CRIT_PER_LEVEL = 0.1;
export const FOCUS_FULL_SEC = 3;
export const FOCUS_MOVE_EPS = 0.01;
/** 獣狩り：獣と飛ぶ敵へのダメージが上がる割合 */
export const BEAST_DAMAGE_PER_LEVEL = 0.1;
/** 野生の勘：罠の威力が上がる割合（1つでも取ると罠の数が WILD_TRAP_BONUS 増える） */
export const WILD_TRAP_POWER_PER_LEVEL = 0.15;
export const WILD_TRAP_BONUS = 1;
/** 獣狩りが効く敵（獣と、飛行する敵） */
export const BEAST_KINDS: readonly string[] = ["rabbit", "wild_dog", "boar", "boar_king", "forest_wolf", "mist_eagle", "harpy"];
