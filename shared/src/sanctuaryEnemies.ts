// 守護神の聖域の敵（D3）：森の番人。結界から聖域までの森にいる。数値はまだ仮。あとで調整する。
// 動きを決めるのは server（enemyAi.ts）。client は見た目にだけ使う

import { colToWorld, rowToWorld } from "./terrain.js";
import type { EnemyDef } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";

export type SanctuaryEnemyKind = "moss_guardian";

export const SANCTUARY_ENEMY_DEFS: Record<SanctuaryEnemyKind, EnemyDef> = {
  // 森の番人：苔むした石の巨体。硬くて遅く、腕を振り下ろして地面を叩く。戦っていなくても苔で少しずつ回復する
  moss_guardian: {
    name: "森の番人",
    radius: 1.7,
    element: "earth",
    hp: 300,
    hpPerLevel: 40,
    attack: 30,
    attackPerLevel: 4,
    defense: 30,
    defensePerLevel: 3,
    walkSpeed: 0.8,
    chaseSpeed: 1.9,
    wanderRadius: 4,
    aggroRange: 13,
    leashRange: 30,
    pack: false,
    attackRange: 3.6,
    windupSec: 1.5,
    dashDistance: 0,
    dashSec: 0.7,
    recoverSec: 1.8,
    power: 1.8,
    respawnSec: 90,
    exp: 70,
    expPerLevel: 8,
    drops: [
      { item: "glow_moss", chance: 0.8, min: 1, max: 2 },
      { item: "moss_core", chance: 0.5, min: 1, max: 1 },
    ],
    slam: { radius: 3.8, reach: 2.6 },
    regen: { ratioPerSec: 0.012 },
  },
};

/** 森の番人の群れ（マスの番号で置く）。結界のすぐ西から聖域の窪地へ向かって、だんだん強くなる（Lv32〜35） */
function m(level: number, col: number, row: number): EnemyCamp {
  return { kind: "moss_guardian", level, x: colToWorld(col), z: rowToWorld(row), count: 1, spread: 0 };
}

export const SANCTUARY_CAMPS: readonly EnemyCamp[] = [
  m(32, 225, 125),
  m(32, 195, 135),
  m(33, 205, 160),
  m(33, 220, 185),
  m(33, 180, 175),
  m(34, 240, 170),
  m(34, 235, 200),
  m(34, 170, 115),
  m(35, 130, 95),
  m(35, 125, 140),
  m(35, 100, 140),
];
