// 古樹の森の敵の特別な動き（C7）：トレントの範囲の叩きつけ。server だけで使う。
// マッシドの胞子の雲は sporeClouds.ts、ふつうの動きは enemyAi.ts

import { PLAYER_RADIUS, slamCenter } from "@mmorpg/shared";
import type { AiContext, EnemySim } from "./enemyTypes.js";

/**
 * 構えの最後に叩きつける：構えのはじめに決めた向きの前方の円の中にいる全員に1回ずつ当てる。
 * そのあと dashSec（秒）は腕を下ろしたまま動かない（dash の状態で待つ）
 */
export function startSlam(e: EnemySim, ctx: AiContext): void {
  const d = e.def;
  const slam = d.slam!;
  const c = slamCenter(d, e.x, e.z, e.facing);
  for (const p of ctx.players) {
    if (p.hp <= 0 || Math.hypot(p.x - c.x, p.z - c.z) > slam.radius + PLAYER_RADIUS) continue;
    ctx.hitPlayer(e, p);
  }
  e.state = "dash";
  e.dashLeft = d.dashSec;
}

/** 叩きつけたあと、腕を下ろしている時間を進める。終わったら、すき（recover）に入る */
export function stepSlam(e: EnemySim, dt: number): void {
  e.dashLeft = Math.max(0, e.dashLeft - dt);
  if (e.dashLeft > 1e-6) return;
  e.state = "recover";
  e.timer = e.def.recoverSec;
}
