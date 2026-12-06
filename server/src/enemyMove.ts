// 敵を目的の場所へ歩かせる（入れない場所は避ける）。server だけで使う

import type { WalkableFn } from "@mmorpg/shared";

/** 動かす敵の位置と向き */
interface Mover {
  x: number;
  z: number;
  facing: number;
}

/**
 * (tx, tz) へ step（m）だけ進み、stop（m）の距離で止まる。着いたか、進めなかったら true。
 * 入れない場所なら、片方の軸だけ進む（壁にそって滑る）
 */
export function moveToward(e: Mover, tx: number, tz: number, step: number, stop: number, walkable: WalkableFn): boolean {
  const dx = tx - e.x;
  const dz = tz - e.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= stop + 1e-3) return true;
  e.facing = Math.atan2(dx, dz);
  const move = Math.min(step, dist - stop);
  const mx = (dx / dist) * move;
  const mz = (dz / dist) * move;
  const tries: Array<[number, number]> = [
    [e.x + mx, e.z + mz],
    ...(Math.abs(mx) >= Math.abs(mz)
      ? ([[e.x + mx, e.z], [e.x, e.z + mz]] as Array<[number, number]>)
      : ([[e.x, e.z + mz], [e.x + mx, e.z]] as Array<[number, number]>)),
  ];
  for (const [x, z] of tries) {
    if (walkable(x, z)) {
      e.x = x;
      e.z = z;
      return move >= dist - stop - 1e-3;
    }
  }
  return true;
}
