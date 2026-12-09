// D2 湖底の遺跡の敵（C6）：遺跡の石兵と、中ボス「遺跡の番人」。数値はまだ仮。あとで調整する。
// 遺跡には水の精霊（lakeEnemies.ts）も出る。動きを決めるのは server（server/src/enemyAi.ts・enemyRuinAi.ts・ruinSim.ts）

import { angleDiff } from "./combat.js";
import type { EnemyAct, EnemyDef } from "./enemyDefs.js";

export type RuinEnemyKind = "ruin_golem" | "ruin_guardian";

export const RUIN_ENEMY_DEFS: Record<RuinEnemyKind, EnemyDef> = {
  // 遺跡の石兵：とても硬く（防御が高い）、動きは遅い。長く構えてから、前の広めの範囲を叩きつける。
  // ふつうの攻撃は通りにくいので、威力の大きいスキル（大技）で崩す
  ruin_golem: {
    name: "遺跡の石兵",
    radius: 0.8,
    element: "earth",
    hp: 120,
    hpPerLevel: 12,
    attack: 12,
    attackPerLevel: 1.5,
    defense: 20,
    defensePerLevel: 1,
    walkSpeed: 0.8,
    chaseSpeed: 1.6,
    wanderRadius: 2,
    aggroRange: 10,
    leashRange: 22,
    pack: true,
    attackRange: 1.6,
    windupSec: 1.3,
    dashDistance: 1.2,
    dashSec: 0.3,
    recoverSec: 1.6,
    power: 1.4,
    respawnSec: 60,
    exp: 20,
    expPerLevel: 4,
    drops: [{ item: "ancient_stone", chance: 0.7, min: 1, max: 2 }],
    sweep: 1,
  },
  // 遺跡の番人（中ボス）：大きな石像。構えてから光線で前を薙ぎ払い、ときどき床の仕掛けを起動する。
  // 薙ぎ払いのあとのすきに、背中の弱点が光る
  ruin_guardian: {
    name: "遺跡の番人",
    radius: 1.3,
    element: "earth",
    hp: 1100,
    hpPerLevel: 0,
    attack: 30,
    attackPerLevel: 0,
    defense: 14,
    defensePerLevel: 0,
    walkSpeed: 1,
    chaseSpeed: 1.6,
    wanderRadius: 0,
    aggroRange: 14,
    leashRange: 40,
    pack: true,
    attackRange: 7,
    windupSec: 1.3,
    dashDistance: 0,
    dashSec: 1,
    recoverSec: 2.6,
    power: 1.3,
    respawnSec: 60,
    exp: 320,
    expPerLevel: 0,
    drops: [
      { item: "guardian_core", chance: 1, min: 1, max: 1 },
      { item: "ancient_stone", chance: 1, min: 2, max: 3 },
    ],
    boss: true,
    beam: { range: 11, arcDeg: 160 },
    weakPoint: { mult: 2.5, arcDeg: 120 },
    traps: { everySec: 9, count: 2, radius: 2.2, delaySec: 1.6, power: 1.1 },
  },
};

/**
 * 光線の薙ぎ払いの、今の向き（敵の向きからのずれ。ラジアン）。progress は 0（始め）〜1（終わり）。
 * 右の端（+arc/2）から左の端（-arc/2）へ動く（client の見た目も同じ式）
 */
export function beamOffset(arcDeg: number, progress: number): number {
  const half = (arcDeg * Math.PI) / 360;
  return half - 2 * half * Math.min(1, Math.max(0, progress));
}

/**
 * 背中の弱点に当たったか。弱点がある敵が攻撃のあとのすき（recover）にいて、
 * 攻撃した人 (ax, az) が、敵 (ex, ez) の背中側の扇（weakPoint.arcDeg）の中にいるとき
 */
export function isWeakPointHit(def: EnemyDef, act: EnemyAct, facing: number, ex: number, ez: number, ax: number, az: number): boolean {
  const w = def.weakPoint;
  if (!w || act !== "recover" || (ax === ex && az === ez)) return false;
  const toAttacker = Math.atan2(ax - ex, az - ez);
  return angleDiff(facing + Math.PI, toAttacker) <= (w.arcDeg * Math.PI) / 360;
}
