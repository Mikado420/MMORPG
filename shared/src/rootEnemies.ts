// D3 古樹の根の迷宮の敵（C8）：中ボス「マッシドキング」と、王が出す分身。数値はまだ仮。あとで調整する。
// 迷宮にはマッシド・トレント（forestEnemies.ts）も出る。動きを決めるのは server（server/src/enemyAi.ts・rootSim.ts）

import type { EnemyDef } from "./enemyDefs.js";

export type RootEnemyKind = "mushroom_king" | "king_clone";

export const ROOT_ENEMY_DEFS: Record<RootEnemyKind, EnemyDef> = {
  // マッシドキング（中ボス）：大きな毒キノコ。構えてから傘で前を叩きつけ、ときどきポイズンスポアをまわりの広い範囲に撒く。
  // 戦っているあいだ分身を出し、HP が半分になると激昂して、すぐに分身を呼ぶ
  mushroom_king: {
    name: "マッシドキング",
    radius: 1.5,
    element: "wind",
    hp: 1500,
    hpPerLevel: 0,
    attack: 30,
    attackPerLevel: 1,
    defense: 15,
    defensePerLevel: 0,
    walkSpeed: 0.9,
    chaseSpeed: 1.8,
    wanderRadius: 0,
    aggroRange: 14,
    leashRange: 40,
    pack: true,
    attackRange: 2.6,
    windupSec: 1.2,
    dashDistance: 0,
    dashSec: 0.6,
    recoverSec: 1.8,
    power: 1.3,
    respawnSec: 60,
    exp: 420,
    expPerLevel: 0,
    drops: [
      { item: "king_spore", chance: 1, min: 1, max: 1 },
      { item: "poison_spore", chance: 1, min: 2, max: 3 },
    ],
    boss: true,
    slam: { radius: 3.6, reach: 1.2 },
    summon: { kind: "king_clone", level: 26, count: 2, everySec: 16, max: 4 },
    enrage: { hpRatio: 0.5, speedMult: 1.25, windupMult: 0.75, powerMult: 1.2 },
    traps: { everySec: 10, count: 4, radius: 2.6, delaySec: 1.5, power: 0.5, spores: 6 },
  },
  // マッシドキングの分身：王と同じ姿の、少し小さく弱い分身。倒れるとポイズンスポアを撒く。経験値もアイテムもない。
  // 王が倒れると、残っている分身も消える
  king_clone: {
    name: "マッシドキングの分身",
    radius: 1.1,
    element: "wind",
    hp: 120,
    hpPerLevel: 8,
    attack: 12,
    attackPerLevel: 1.5,
    defense: 6,
    defensePerLevel: 0,
    walkSpeed: 1.1,
    chaseSpeed: 2.4,
    wanderRadius: 2,
    aggroRange: 16,
    leashRange: 40,
    pack: true,
    attackRange: 1.2,
    windupSec: 0.9,
    dashDistance: 1.5,
    dashSec: 0.35,
    recoverSec: 1.4,
    power: 0.9,
    respawnSec: 60,
    exp: 0,
    expPerLevel: 0,
    drops: [],
    spores: { radius: 3, sec: 4 },
  },
};
