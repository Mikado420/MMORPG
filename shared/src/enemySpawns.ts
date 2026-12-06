// 敵の出現場所（王都の北門の外に広がる草原）。数値はまだ仮。あとで調整する。
// 座標は m（x：東、z：北）。王都の中心は (SPAWN_X, SPAWN_Z)、北門の外のかかしは (SCARECROW_X, SCARECROW_Z)

import { SCARECROW_X, SCARECROW_Z } from "./constants.js";
import type { EnemyKind } from "./enemyDefs.js";

/** 敵の群れ1つぶん（同じ種類・同じレベルの敵が、中心のまわりに並ぶ） */
export interface EnemyCamp {
  kind: EnemyKind;
  level: number;
  x: number;
  z: number;
  /** 何体いるか */
  count: number;
  /** 中心から、それぞれの出現位置までの距離（m）。1体なら中心に置く */
  spread: number;
  /** 王都の方を向かせるなど、最初の向き（ラジアン。0 で北） */
  facing?: number;
}

/** 敵1体ぶんの出現位置 */
export interface EnemySpawn {
  /** 敵の id（出現位置ごとに決まり、倒されて戻ってきても同じ） */
  id: string;
  kind: EnemyKind;
  level: number;
  x: number;
  z: number;
  facing: number;
  /** 群れの番号（同じ群れは一緒に動く） */
  camp: number;
}

/** 第1大陸・草原の敵の群れ（王都に近いほど弱い） */
export const ENEMY_CAMPS: readonly EnemyCamp[] = [
  // 訓練用のかかし（王都の北門の外。南を向く）
  { kind: "scarecrow", level: 1, x: SCARECROW_X, z: SCARECROW_Z, count: 1, spread: 0, facing: Math.PI },
  // 草原スライム
  { kind: "slime", level: 1, x: -30, z: -570, count: 3, spread: 3 },
  { kind: "slime", level: 2, x: 45, z: -555, count: 3, spread: 3 },
  { kind: "slime", level: 3, x: -55, z: -505, count: 4, spread: 3.5 },
  { kind: "slime", level: 4, x: 25, z: -480, count: 3, spread: 3 },
  // 角兎（1体ずつ）
  { kind: "rabbit", level: 2, x: 75, z: -590, count: 1, spread: 0 },
  { kind: "rabbit", level: 3, x: -85, z: -560, count: 1, spread: 0 },
  { kind: "rabbit", level: 4, x: 70, z: -510, count: 1, spread: 0 },
  { kind: "rabbit", level: 5, x: -15, z: -450, count: 1, spread: 0 },
  { kind: "rabbit", level: 6, x: 100, z: -460, count: 1, spread: 0 },
];

/** 群れの一覧を、1体ずつの出現位置に直す（いつも同じ結果になる） */
export function expandCamps(camps: readonly EnemyCamp[] = ENEMY_CAMPS): EnemySpawn[] {
  const list: EnemySpawn[] = [];
  const perKind = new Map<EnemyKind, number>();
  camps.forEach((c, camp) => {
    for (let i = 0; i < c.count; i++) {
      const n = (perKind.get(c.kind) ?? 0) + 1;
      perKind.set(c.kind, n);
      const a = (i / c.count) * Math.PI * 2;
      const r = c.count > 1 ? c.spread : 0;
      list.push({
        id: `${c.kind}-${n}`,
        kind: c.kind,
        level: c.level,
        x: c.x + Math.sin(a) * r,
        z: c.z + Math.cos(a) * r,
        // 向きが決まっていなければ、外側を向かせる
        facing: c.facing ?? a,
        camp,
      });
    }
  });
  return list;
}
