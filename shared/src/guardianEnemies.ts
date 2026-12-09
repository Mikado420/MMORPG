// 大ボス「大樹の守護神」（D4）と、守護神が呼ぶ森の精霊。数値はまだ仮。あとで調整する。
// 動きを決めるのは server（guardianSim.ts）。client は見た目にだけ使う。
// 守護神は、攻撃のたびに「突進・角の薙ぎ払い・踏みつけ」のどれかを選び、その技の決まり（GUARDIAN_MOVES）に入れ替わる

import type { EnemyDef } from "./enemyDefs.js";

export type GuardianEnemyKind = "forest_guardian" | "forest_spirit";

/** 守護神の体の半径（m）。踏みつけの衝撃波を体の真ん中から広げるのに使う */
export const GUARDIAN_RADIUS = 2.2;

export const GUARDIAN_ENEMY_DEFS: Record<GuardianEnemyKind, EnemyDef> = {
  // 大樹の守護神：光る苔と花をまとった巨大な鹿。ここの値は「突進・薙ぎ払い・踏みつけ」の共通の部分
  forest_guardian: {
    name: "大樹の守護神",
    radius: GUARDIAN_RADIUS,
    element: "wind",
    hp: 3200,
    hpPerLevel: 0,
    attack: 34,
    attackPerLevel: 1,
    defense: 15,
    defensePerLevel: 0,
    walkSpeed: 1.2,
    chaseSpeed: 2.6,
    wanderRadius: 0,
    aggroRange: 24,
    leashRange: 80,
    pack: false,
    attackRange: 2.5,
    windupSec: 1.1,
    dashDistance: 0,
    dashSec: 0.6,
    recoverSec: 1.5,
    power: 1.1,
    respawnSec: 600,
    exp: 900,
    expPerLevel: 0,
    drops: [
      { item: "guardian_horn", chance: 1, min: 1, max: 1 },
      { item: "guardian_moss_hide", chance: 1, min: 1, max: 2 },
      { item: "sanctuary_flower", chance: 1, min: 1, max: 2 },
    ],
    boss: true,
  },
  // 森の精霊：守護神が呼ぶ小さな光の精。ふわふわ近づいて体当たりする（弱い）
  forest_spirit: {
    name: "森の精霊",
    radius: 0.6,
    element: "wind",
    hp: 90,
    hpPerLevel: 4,
    attack: 8,
    attackPerLevel: 0.3,
    defense: 4,
    defensePerLevel: 0,
    walkSpeed: 1.5,
    chaseSpeed: 3.2,
    wanderRadius: 2,
    aggroRange: 30,
    leashRange: 80,
    pack: true,
    attackRange: 1.2,
    windupSec: 0.8,
    dashDistance: 2,
    dashSec: 0.3,
    recoverSec: 1.3,
    power: 1,
    respawnSec: 60,
    exp: 0,
    expPerLevel: 0,
    drops: [],
    flies: { hover: 1.2 },
  },
};

/** 守護神のふつうの技（突進・角の薙ぎ払い・踏みつけ） */
export type GuardianMove = "charge" | "sweep" | "stomp";

/** 技ごとに、元の決まりから入れ替える値 */
export const GUARDIAN_MOVES: Record<GuardianMove, Partial<EnemyDef>> = {
  // 突進：離れた相手へ、長い構えのあと一直線に走り抜ける（通り道の全員に当たる。柱にぶつかると止まる。構えのはじめの向きのまま走る）
  charge: { attackRange: 10, windupSec: 1.2, dashDistance: 14, dashSec: 0.75, recoverSec: 1.6, power: 1.1, sweep: 0.8, lockAim: true },
  // 角の薙ぎ払い：前方の広い扇を、角で右から左へ払う（構えを見て後ろへ回れば当たらない）
  sweep: { attackRange: 2.6, windupSec: 0.9, dashSec: 0.5, recoverSec: 1.4, power: 0.9, beam: { range: 4.2, arcDeg: 150 } },
  // 前脚の踏みつけ：体のまわりに衝撃波を広げる（構えを見て離れれば当たらない）
  stomp: { attackRange: 2.2, windupSec: 1.3, dashSec: 0.6, recoverSec: 1.6, power: 1.0, slam: { radius: 6.5, reach: -GUARDIAN_RADIUS } },
};

/** 段階2から：森の精霊を呼ぶ（戦っているあいだ、決まった間隔で） */
export const GUARDIAN_SUMMON: NonNullable<EnemyDef["summon"]> = { kind: "forest_spirit", level: 30, count: 2, everySec: 22, max: 2 };

/** 段階3から：地面から根が次々に生える範囲攻撃（床の仕掛けと同じ仕組み） */
export const GUARDIAN_ROOTS: NonNullable<EnemyDef["traps"]> = { everySec: 8, count: 5, radius: 2.2, delaySec: 1.4, power: 0.6 };
