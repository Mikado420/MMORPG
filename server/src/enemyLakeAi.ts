// 鏡の湖の敵の特別な動き（C5）：湖ガエルの舌で引き寄せる、湖の大ナマズが湖を泳ぐ。server だけで使う。
// ふつうの動きは enemyAi.ts、飛び道具は enemyCaveAi.ts

import { PLAYER_RADIUS, PULL_SPEED, nearLakeWater, type WalkableFn } from "@mmorpg/shared";
import type { AiContext, AiPlayer, EnemySim } from "./enemyTypes.js";

/** 泳ぐ敵が動ける場所：陸の入れる場所と、湖の水とその岸 */
export function swimWalkable(walkable: WalkableFn): WalkableFn {
  return (x, z) => walkable(x, z) || nearLakeWater(x, z);
}

/** 舌（引き寄せる弾）が当たったら呼ぶ。このあとのすきのあいだ、当たった人を引き寄せる */
export function startPull(e: EnemySim, hit: AiPlayer): void {
  if (e.def.shot?.pull !== undefined) e.pullId = hit.id;
}

/**
 * 引き寄せている人を、敵の体の表面から shot.pull（m）の所まで、PULL_SPEED で引っぱる。
 * 着いた・倒れた・入れない場所に当たったら、引き寄せるのをやめる
 */
export function stepPull(e: EnemySim, dt: number, ctx: AiContext): void {
  const p = ctx.players.find((q) => q.id === e.pullId);
  const stop = e.radius + PLAYER_RADIUS + (e.def.shot?.pull ?? 0);
  if (!p || p.hp <= 0) {
    e.pullId = null;
    return;
  }
  const dx = e.x - p.x;
  const dz = e.z - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= stop + 1e-3) {
    e.pullId = null;
    return;
  }
  const step = Math.min(PULL_SPEED * dt, dist - stop);
  const nx = p.x + (dx / dist) * step;
  const nz = p.z + (dz / dist) * step;
  if (!ctx.movePlayer(p.id, nx, nz)) {
    e.pullId = null;
    return;
  }
  p.x = nx;
  p.z = nz;
}
