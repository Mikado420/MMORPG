// 古樹の森の敵（C7）：ウッドハウンド・マッシド・トレント。数値はまだ仮。あとで調整する。
// 動きを決めるのは server（server/src/enemyAi.ts・enemyForestAi.ts）。client は見た目にだけ使う

import type { EnemyDef } from "./enemyDefs.js";

export type ForestEnemyKind = "forest_wolf" | "poison_shroom" | "treant";

export const FOREST_ENEMY_DEFS: Record<ForestEnemyKind, EnemyDef> = {
  // ウッドハウンド：3〜4頭の群れで、相手のまわりへ回り込んでから噛みつく（ハウンドより速く、回り込みも鋭い）
  forest_wolf: {
    name: "ウッドハウンド",
    radius: 0.55,
    element: "wind",
    hp: 70,
    hpPerLevel: 11,
    attack: 13,
    attackPerLevel: 2,
    defense: 4,
    defensePerLevel: 1,
    walkSpeed: 2.4,
    chaseSpeed: 5.6,
    wanderRadius: 7,
    aggroRange: 13,
    leashRange: 30,
    pack: true,
    attackRange: 1.2,
    windupSec: 0.4,
    dashDistance: 2,
    dashSec: 0.2,
    recoverSec: 1,
    power: 1,
    respawnSec: 30,
    exp: 12,
    expPerLevel: 3,
    drops: [
      { item: "wolf_pelt", chance: 0.6, min: 1, max: 1 },
      { item: "beast_meat", chance: 0.35, min: 1, max: 1 },
    ],
    surround: 0.08,
  },
  // マッシド：ゆっくり歩いて体当たりする。倒れると、その場にポイズンスポアの雲を残す（近くで倒すと毒になる）
  poison_shroom: {
    name: "マッシド",
    radius: 0.65,
    element: "wind",
    hp: 90,
    hpPerLevel: 13,
    attack: 14,
    attackPerLevel: 2,
    defense: 6,
    defensePerLevel: 1,
    walkSpeed: 0.8,
    chaseSpeed: 2,
    wanderRadius: 4,
    aggroRange: 10,
    leashRange: 22,
    pack: true,
    attackRange: 1,
    windupSec: 0.8,
    dashDistance: 1.5,
    dashSec: 0.35,
    recoverSec: 1.4,
    power: 1.1,
    respawnSec: 35,
    exp: 15,
    expPerLevel: 3,
    drops: [
      { item: "poison_spore", chance: 0.6, min: 1, max: 2 },
      { item: "herb", chance: 0.3, min: 1, max: 1 },
    ],
    spores: { radius: 3.5, sec: 5 },
  },
  // トレント：大きく硬い。長く腕を振り上げてから、前の広い範囲を叩きつける（振り上げを見て離れれば当たらない）
  treant: {
    name: "トレント",
    radius: 1.4,
    element: "wind",
    hp: 220,
    hpPerLevel: 24,
    attack: 22,
    attackPerLevel: 3,
    defense: 12,
    defensePerLevel: 2,
    walkSpeed: 0.9,
    chaseSpeed: 1.9,
    wanderRadius: 3,
    aggroRange: 12,
    leashRange: 26,
    pack: false,
    attackRange: 3.2,
    windupSec: 1.4,
    dashDistance: 0,
    dashSec: 0.6,
    recoverSec: 1.6,
    power: 1.6,
    respawnSec: 60,
    exp: 30,
    expPerLevel: 6,
    drops: [
      { item: "treant_bark", chance: 0.7, min: 1, max: 2 },
      { item: "herb", chance: 0.4, min: 1, max: 2 },
    ],
    slam: { radius: 3.4, reach: 2.4 },
  },
};

/** 叩きつけの円の中心（m）。enemy の位置・向き（ラジアン。0 で北）から求める。server と client で同じ式を使う */
export function slamCenter(def: EnemyDef, x: number, z: number, facing: number): { x: number; z: number } {
  const r = def.radius + (def.slam?.reach ?? 0);
  return { x: x + Math.sin(facing) * r, z: z + Math.cos(facing) * r };
}
