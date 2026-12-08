// 夜の敵（E6）：難破船の亡霊・動くカカシ・いたずら妖精・骸骨兵。夜だけ出て、朝になると消える。数値はまだ仮。あとで調整する。
// 動きを決めるのは server（enemyAi.ts と enemyNightAi.ts）。client は見た目にだけ使う

import type { EnemyDef } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";
import { ITEM_IDS, type ItemId } from "./items.js";

export type NightEnemyKind = "shipwreck_ghost" | "walking_scarecrow" | "mischief_fairy" | "skeleton_soldier";

/** 難破船の亡霊の、物理ダメージの倍率（半分） */
export const GHOST_PHYSICAL_MULT = 0.5;
/** いたずら妖精が素材を盗んでから、逃げ切るまでの時間（秒） */
export const FAIRY_FLEE_SEC = 30;
/** いたずら妖精が逃げるときの速さ（m/秒） */
export const FAIRY_FLEE_SPEED = 5;
/** いたずら妖精が、範囲攻撃に当たって姿が見えている時間（秒） */
export const FAIRY_REVEAL_SEC = 3;
/** 骸骨兵が倒されてから起き上がるまでの時間（秒）と、起き上がったときの HP の割合 */
export const SKELETON_RISE_SEC = 5;
export const SKELETON_RISE_HP_RATIO = 0.5;

/** 姿を消している敵（いたずら妖精）に当たる範囲攻撃の、扇の広さ（度）の下限。火球・跳躍斬り・これ以上広い扇（薙ぎ払い）は姿をあぶり出す */
export const CLOAK_AREA_ARC_DEG = 180;

/** 盗まれない持ち物（店で買える回復薬・解毒薬）。それ以外の素材から盗む */
const NOT_STOLEN: readonly ItemId[] = ["potion", "antidote"];

/** 盗める素材か */
export function isStealable(item: ItemId): boolean {
  return ITEM_IDS.includes(item) && !NOT_STOLEN.includes(item);
}

/** 光属性の攻撃か（骸骨兵の起き上がりを防ぐ） */
export function isLightAttack(element: string): boolean {
  return element === "light";
}

export const NIGHT_ENEMY_DEFS: Record<NightEnemyKind, EnemyDef> = {
  // 難破船の亡霊：ふわふわ近づいて、触れて生気を奪う。物理ダメージが半分（魔法・光や火などの属性攻撃は効く）
  shipwreck_ghost: {
    name: "難破船の亡霊",
    radius: 0.6,
    element: "dark",
    hp: 90,
    hpPerLevel: 14,
    attack: 15,
    attackPerLevel: 2.5,
    defense: 5,
    defensePerLevel: 1,
    walkSpeed: 1.4,
    chaseSpeed: 3.4,
    wanderRadius: 8,
    aggroRange: 12,
    leashRange: 26,
    pack: false,
    attackRange: 1.6,
    windupSec: 0.7,
    dashDistance: 2.4,
    dashSec: 0.3,
    recoverSec: 1.3,
    power: 1.2,
    respawnSec: 30,
    exp: 14,
    expPerLevel: 3,
    drops: [
      { item: "old_gold_coin", chance: 0.6, min: 1, max: 2 },
      { item: "ghost_cloth", chance: 0.5, min: 1, max: 1 },
    ],
    flies: { hover: 0.5 },
    nightOnly: true,
    physicalMult: GHOST_PHYSICAL_MULT,
  },
  // 動くカカシ：畑から動かず、近づく人に魔法の弾を撃つ（横へよければ当たらない）
  walking_scarecrow: {
    name: "動くカカシ",
    radius: 0.55,
    element: "earth",
    hp: 80,
    hpPerLevel: 12,
    attack: 13,
    attackPerLevel: 2,
    defense: 5,
    defensePerLevel: 1,
    walkSpeed: 0,
    chaseSpeed: 0,
    wanderRadius: 0,
    aggroRange: 13,
    leashRange: 40,
    pack: false,
    attackRange: 12,
    windupSec: 0.9,
    dashDistance: 16,
    dashSec: 1,
    recoverSec: 1.6,
    power: 1,
    respawnSec: 30,
    exp: 10,
    expPerLevel: 3,
    drops: [
      { item: "old_straw", chance: 0.7, min: 1, max: 2 },
      { item: "cursed_cloth", chance: 0.4, min: 1, max: 1 },
    ],
    shot: { width: 0.4 },
    nightOnly: true,
  },
  // いたずら妖精：姿を消して近づき、素材を1個盗んで逃げる。倒せば取り返せる。逃げ切られたら失う
  mischief_fairy: {
    name: "いたずら妖精",
    radius: 0.35,
    element: "wind",
    hp: 50,
    hpPerLevel: 8,
    attack: 8,
    attackPerLevel: 1.5,
    defense: 4,
    defensePerLevel: 1,
    walkSpeed: 2.2,
    chaseSpeed: 6,
    wanderRadius: 7,
    aggroRange: 12,
    leashRange: 24,
    pack: false,
    attackRange: 1,
    windupSec: 0.35,
    dashDistance: 1.8,
    dashSec: 0.15,
    recoverSec: 1,
    power: 0.6,
    respawnSec: 40,
    exp: 16,
    expPerLevel: 3,
    drops: [{ item: "fairy_dust", chance: 0.7, min: 1, max: 1 }],
    flies: { hover: 1 },
    nightOnly: true,
    cloak: { revealSec: FAIRY_REVEAL_SEC },
    steal: { fleeSec: FAIRY_FLEE_SEC, fleeSpeed: FAIRY_FLEE_SPEED },
  },
  // 骸骨兵：剣で斬りかかる。倒しても5秒後に一度だけ起き上がる。光属性でとどめを刺すと起き上がらない
  skeleton_soldier: {
    name: "骸骨兵",
    radius: 0.5,
    element: "dark",
    hp: 120,
    hpPerLevel: 16,
    attack: 19,
    attackPerLevel: 3,
    defense: 8,
    defensePerLevel: 1.5,
    walkSpeed: 1.3,
    chaseSpeed: 3.3,
    wanderRadius: 6,
    aggroRange: 12,
    leashRange: 26,
    pack: false,
    attackRange: 1.4,
    windupSec: 0.8,
    dashDistance: 2.2,
    dashSec: 0.3,
    recoverSec: 1.4,
    power: 1.3,
    respawnSec: 30,
    exp: 22,
    expPerLevel: 4,
    drops: [
      { item: "old_bone", chance: 0.8, min: 1, max: 2 },
      { item: "rusty_sword", chance: 0.3, min: 1, max: 1 },
    ],
    nightOnly: true,
    rise: { sec: SKELETON_RISE_SEC, hpRatio: SKELETON_RISE_HP_RATIO },
  },
};

/** 夜の敵の出現場所（難破船の浜・畑・妖精の輪・古い墓所）。夜の敵は夜だけ現れる */
export const NIGHT_CAMPS: readonly EnemyCamp[] = [
  // 難破船の浜（難破船のまわり）
  { kind: "shipwreck_ghost", level: 12, x: -780, z: -800, count: 1, spread: 0 },
  { kind: "shipwreck_ghost", level: 14, x: -792, z: -778, count: 1, spread: 0 },
  { kind: "shipwreck_ghost", level: 15, x: -762, z: -818, count: 1, spread: 0 },
  { kind: "shipwreck_ghost", level: 16, x: -770, z: -775, count: 1, spread: 0 },
  // 風車の丘の農村の畑（村をとりまく畑に、離れて立つ）
  { kind: "walking_scarecrow", level: 9, x: 330, z: -400, count: 1, spread: 0 },
  { kind: "walking_scarecrow", level: 10, x: 480, z: -390, count: 1, spread: 0 },
  { kind: "walking_scarecrow", level: 12, x: 485, z: -500, count: 1, spread: 0 },
  { kind: "walking_scarecrow", level: 13, x: 325, z: -495, count: 1, spread: 0 },
  // 妖精の輪のまわり
  { kind: "mischief_fairy", level: 14, x: -300, z: 165, count: 2, spread: 5 },
  { kind: "mischief_fairy", level: 17, x: -295, z: 150, count: 1, spread: 0 },
  { kind: "mischief_fairy", level: 20, x: -310, z: 180, count: 1, spread: 0 },
  // 古い墓所（森の北の外れ）
  { kind: "skeleton_soldier", level: 20, x: 385, z: 735, count: 1, spread: 0 },
  { kind: "skeleton_soldier", level: 22, x: 415, z: 745, count: 1, spread: 0 },
  { kind: "skeleton_soldier", level: 24, x: 400, z: 760, count: 1, spread: 0 },
  { kind: "skeleton_soldier", level: 26, x: 425, z: 725, count: 1, spread: 0 },
];
