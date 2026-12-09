// 霧の渓谷の敵（D2）：ミストフライ・岩トカゲ・ミストフェアリー・水晶スライムと、フィールドボス「ミストドラゴン」。数値はまだ仮。あとで調整する。
// 動きを決めるのは server（enemyAi.ts・enemyGorgeAi.ts）。client は見た目にだけ使う

import { colToWorld, rowToWorld } from "./terrain.js";
import { weaponBooks } from "./weapons.js";
import type { EnemyDef } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";

/** ミストドラゴンが岩蜥蜴の鱗鎧のレシピ書を落とす確率 */
export const DRAGON_ARMOR_BOOK_CHANCE = 0.3;

/** ミストドラゴンの尾の薙ぎ払い：体のふちから届く距離（m）・構える時間（秒）・後ろへはじく距離（m）・攻撃力の倍率 */
export const DRAGON_TAIL_RANGE = 4;
export const DRAGON_TAIL_WINDUP_SEC = 0.7;
export const DRAGON_TAIL_KNOCKBACK = 6;
export const DRAGON_TAIL_POWER = 0.9;

export type GorgeEnemyKind = "mist_eagle" | "rock_lizard" | "harpy" | "crystal_slime" | "mist_lord";

export const GORGE_ENEMY_DEFS: Record<GorgeEnemyKind, EnemyDef> = {
  // ミストフライ（灰色の大きなコウモリ）：霧の中で旋回し、急に向きを変えて遠くから飛びかかる（遠距離の攻撃で落とすと楽）
  mist_eagle: {
    name: "ミストフライ",
    radius: 0.9,
    element: "wind",
    hp: 110,
    hpPerLevel: 15,
    attack: 20,
    attackPerLevel: 3,
    defense: 8,
    defensePerLevel: 1,
    walkSpeed: 3,
    chaseSpeed: 6,
    wanderRadius: 12,
    aggroRange: 20,
    leashRange: 40,
    pack: false,
    attackRange: 11,
    windupSec: 0.9,
    dashDistance: 15,
    dashSec: 0.5,
    recoverSec: 1.8,
    power: 1.5,
    respawnSec: 45,
    exp: 28,
    expPerLevel: 5,
    drops: [{ item: "eagle_feather", chance: 0.6, min: 1, max: 2 }],
    flies: { hover: 3.2 },
  },
  // 岩トカゲ：苔むした岩に化けて待ち伏せ、近づくと飛びかかる。硬い
  rock_lizard: {
    name: "岩トカゲ",
    radius: 0.9,
    element: "earth",
    hp: 170,
    hpPerLevel: 20,
    attack: 22,
    attackPerLevel: 3,
    defense: 18,
    defensePerLevel: 2,
    walkSpeed: 1.5,
    chaseSpeed: 4.5,
    wanderRadius: 3,
    aggroRange: 12,
    leashRange: 26,
    pack: false,
    attackRange: 1.6,
    windupSec: 0.5,
    dashDistance: 3,
    dashSec: 0.25,
    recoverSec: 1.5,
    power: 1.4,
    respawnSec: 50,
    exp: 26,
    expPerLevel: 5,
    drops: [
      { item: "lizard_scale", chance: 0.6, min: 1, max: 2 },
      { item: "silver_ore", chance: 0.3, min: 1, max: 1 },
    ],
    ambush: { revealRange: 4 },
  },
  // ミストフェアリー（霧でできた小さな妖精）：群れで宙を舞い、ときどき霧に溶けて見えにくくなる。冷たい霧を吹きかけて近くの全員の動きを遅くする
  harpy: {
    name: "ミストフェアリー",
    radius: 0.7,
    element: "wind",
    hp: 85,
    hpPerLevel: 12,
    attack: 16,
    attackPerLevel: 2.5,
    defense: 5,
    defensePerLevel: 1,
    walkSpeed: 2.5,
    chaseSpeed: 5,
    wanderRadius: 8,
    aggroRange: 18,
    leashRange: 36,
    pack: true,
    attackRange: 7,
    windupSec: 0.8,
    dashDistance: 0,
    dashSec: 0.6,
    recoverSec: 2,
    power: 0.8,
    respawnSec: 40,
    exp: 24,
    expPerLevel: 4,
    drops: [{ item: "harpy_feather", chance: 0.6, min: 1, max: 2 }],
    surround: 0.1,
    flies: { hover: 2.4 },
    screech: { range: 9, slowSec: 4 },
  },
  // 水晶スライム：水晶のそばにいる。魔法は跳ね返し、剣などの物理に弱い
  crystal_slime: {
    name: "水晶スライム",
    radius: 0.8,
    element: "water",
    hp: 150,
    hpPerLevel: 18,
    attack: 20,
    attackPerLevel: 3,
    defense: 10,
    defensePerLevel: 1,
    walkSpeed: 1,
    chaseSpeed: 2.2,
    wanderRadius: 5,
    aggroRange: 10,
    leashRange: 22,
    pack: true,
    attackRange: 1,
    windupSec: 0.7,
    dashDistance: 2,
    dashSec: 0.3,
    recoverSec: 1.2,
    power: 1.1,
    respawnSec: 45,
    exp: 30,
    expPerLevel: 5,
    drops: [{ item: "crystal_shard", chance: 0.7, min: 1, max: 2 }],
    reflect: { ratio: 0.5, physical: 1.5 },
  },
  // ミストドラゴン（フィールドボス）：渓谷の高台に止まる翼竜。霧のブレスを吐いてまわりに霧を広げ、構えてから広く急降下する。近くの人は尾で薙ぎ払って後ろへはじく
  mist_lord: {
    name: "ミストドラゴン",
    radius: 1.8,
    element: "wind",
    hp: 700,
    hpPerLevel: 32,
    attack: 28,
    attackPerLevel: 3,
    defense: 12,
    defensePerLevel: 1,
    walkSpeed: 2.5,
    chaseSpeed: 5,
    wanderRadius: 10,
    aggroRange: 22,
    leashRange: 50,
    pack: false,
    attackRange: 12,
    windupSec: 1.2,
    dashDistance: 17,
    dashSec: 0.8,
    recoverSec: 2.2,
    power: 1.5,
    respawnSec: 300,
    exp: 320,
    expPerLevel: 0,
    drops: [
      { item: "mist_feather", chance: 1, min: 1, max: 1 },
      { item: "eagle_feather", chance: 1, min: 2, max: 4 },
      { item: "silver_ore", chance: 1, min: 2, max: 3 },
    ],
    // レシピ書：自分の職業の霧の武器は必ず、岩蜥蜴の鱗鎧は確率で
    recipeDrops: [{ books: weaponBooks("mist"), chance: 1, ownJob: true }, { books: ["lizard_armor"], chance: DRAGON_ARMOR_BOOK_CHANCE }],
    sweep: 1.8,
    boss: true,
    flies: { hover: 4 },
    mist: { radius: 30 },
    tail: { range: DRAGON_TAIL_RANGE, windupSec: DRAGON_TAIL_WINDUP_SEC, knockback: DRAGON_TAIL_KNOCKBACK, power: DRAGON_TAIL_POWER },
  },
};

/** 霧の渓谷の敵の群れ（マスの番号で置く）。南の坂から北の大滝へ向かって、だんだん強くなる */
function g(kind: GorgeEnemyKind, level: number, col: number, row: number, count: number): EnemyCamp {
  return { kind, level, x: colToWorld(col), z: rowToWorld(row), count, spread: count > 1 ? 3 : 0 };
}

export const GORGE_CAMPS: readonly EnemyCamp[] = [
  // 東の高台（ミストドラゴンのいる側）。森の村から橋を渡り、坂を登って入る
  g("rock_lizard", 23, 880, 330, 1),
  g("rock_lizard", 24, 920, 310, 1),
  g("rock_lizard", 25, 870, 290, 1),
  g("crystal_slime", 26, 905, 290, 3),
  g("crystal_slime", 27, 870, 268, 2),
  g("mist_eagle", 23, 930, 330, 1),
  g("mist_eagle", 25, 915, 250, 1),
  g("harpy", 26, 935, 225, 3),
  g("rock_lizard", 27, 940, 270, 1),
  g("mist_eagle", 28, 915, 178, 1),
  g("harpy", 28, 925, 100, 3),
  g("rock_lizard", 29, 920, 92, 1),
  // ミストドラゴン（吊り橋の東の端の先の高台）
  g("mist_lord", 29, 902, 208, 1),
  // 西の崖の上（吊り橋の西の端のまわり）
  g("mist_eagle", 27, 800, 110, 1),
  g("harpy", 27, 775, 125, 3),
  g("rock_lizard", 26, 780, 95, 1),
  g("rock_lizard", 28, 815, 140, 1),
  g("crystal_slime", 29, 800, 182, 2),
  g("mist_eagle", 30, 790, 160, 1),
];
