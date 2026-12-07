// 鏡の湖の敵（C5）：湖ガエル・湖の大ナマズ・水の精。数値はまだ仮。あとで調整する。
// 動きを決めるのは server（server/src/enemyAi.ts・enemyLakeAi.ts）。client は見た目にだけ使う

import type { EnemyAct, EnemyDef } from "./enemyDefs.js";
import { isLakeCell, worldToCol, worldToRow } from "./terrain.js";

export type LakeEnemyKind = "lake_frog" | "giant_catfish" | "water_spirit";

export const LAKE_ENEMY_DEFS: Record<LakeEnemyKind, EnemyDef> = {
  // 湖ガエル：少し離れた所で構えて舌をのばす。舌に当たると、カエルの目の前まで引き寄せられる
  lake_frog: {
    name: "湖ガエル",
    radius: 0.6,
    element: "water",
    hp: 80,
    hpPerLevel: 12,
    attack: 13,
    attackPerLevel: 2,
    defense: 5,
    defensePerLevel: 1,
    walkSpeed: 1.4,
    chaseSpeed: 3.2,
    wanderRadius: 6,
    aggroRange: 11,
    leashRange: 26,
    pack: false,
    attackRange: 6,
    windupSec: 0.7,
    dashDistance: 7.5,
    dashSec: 0.25,
    recoverSec: 1.3,
    power: 0.8,
    respawnSec: 30,
    exp: 11,
    expPerLevel: 3,
    drops: [{ item: "frog_leg", chance: 0.65, min: 1, max: 2 }],
    shot: { width: 0.35, pull: 1.4 },
  },
  // 湖の大ナマズ：ふだんは水の中に潜っていて攻撃できない。岸に近づいた人へ、水の中から飛び出して体当たりする。
  // 陸に上がると動きは遅く、体当たりのあとのすきが長い
  giant_catfish: {
    name: "湖の大ナマズ",
    radius: 1.0,
    element: "water",
    hp: 120,
    hpPerLevel: 16,
    attack: 16,
    attackPerLevel: 2,
    defense: 7,
    defensePerLevel: 1,
    walkSpeed: 1.0,
    chaseSpeed: 2.4,
    wanderRadius: 5,
    aggroRange: 10,
    leashRange: 18,
    pack: false,
    attackRange: 7,
    windupSec: 0.8,
    dashDistance: 10,
    dashSec: 0.45,
    recoverSec: 2.2,
    power: 1.5,
    respawnSec: 40,
    exp: 16,
    expPerLevel: 4,
    drops: [
      { item: "catfish_whisker", chance: 0.6, min: 1, max: 1 },
      { item: "fish_big", chance: 0.3, min: 1, max: 1 },
    ],
    swims: true,
  },
  // 水の精：宙に浮かび、近づかれると下がって間をとり、離れた所から水の魔法を放つ（2体の群れ）
  water_spirit: {
    name: "水の精",
    radius: 0.5,
    element: "water",
    hp: 75,
    hpPerLevel: 11,
    attack: 15,
    attackPerLevel: 2,
    defense: 4,
    defensePerLevel: 1,
    walkSpeed: 1.2,
    chaseSpeed: 2.6,
    wanderRadius: 6,
    aggroRange: 13,
    leashRange: 28,
    pack: true,
    attackRange: 11,
    windupSec: 0.9,
    dashDistance: 13,
    dashSec: 0.65,
    recoverSec: 1.6,
    power: 1.1,
    respawnSec: 35,
    exp: 14,
    expPerLevel: 4,
    drops: [{ item: "water_essence", chance: 0.6, min: 1, max: 1 }],
    shot: { width: 0.45 },
    keepAway: 6,
  },
};

/** 引き寄せる速さ（m/秒）。舌が当たったら、この速さでカエルの前まで引っぱる */
export const PULL_SPEED = 16;

/** 泳ぐ敵が、湖の水からこの距離（m）までは岸に上がれる（岸の急な所を越えて陸へ出るため） */
export const SWIM_SHORE_REACH = 4;

/** (x, z) が湖の水の中か（地形図の湖の形と同じ） */
export function inLakeWater(x: number, z: number): boolean {
  return isLakeCell(Math.round(worldToCol(x)), Math.round(worldToRow(z)));
}

/** (x, z) が湖の水の中か、水から SWIM_SHORE_REACH 以内か（泳ぐ敵が動ける所） */
export function nearLakeWater(x: number, z: number): boolean {
  const r = SWIM_SHORE_REACH;
  return inLakeWater(x, z) || inLakeWater(x + r, z) || inLakeWater(x - r, z) || inLakeWater(x, z + r) || inLakeWater(x, z - r);
}

/**
 * 水の中に潜っているか（攻撃が当たらず、見た目は水面の波紋だけ）。
 * 泳ぐ敵が湖の水の中で、止まっているか動いているとき。構え・体当たり・すきのあいだは姿を見せる
 */
export function isSubmerged(def: EnemyDef, act: EnemyAct, x: number, z: number): boolean {
  return !!def.swims && (act === "idle" || act === "move") && inLakeWater(x, z);
}
