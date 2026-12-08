// 夜の敵の特別な動き（E6）：盗んで逃げる（いたずら妖精）。server だけで使う。ふつうの動きは enemyAi.ts

import { PLAYER_RADIUS } from "@mmorpg/shared";
import { moveToward } from "./enemyMove.js";
import type { AiContext, EnemySim } from "./enemyTypes.js";

/** 戦っている途中ではない（出ていても、朝になったら消えてよい）状態か */
export function isPeaceful(e: EnemySim): boolean {
  return e.state === "idle" || e.state === "wander" || e.state === "return";
}

/** 素材を盗んで逃げ始める（持ち物から盗んだ素材と持ち主は carry に入れてから呼ぶ） */
export function startFlee(e: EnemySim): void {
  e.state = "flee";
  e.targetId = null;
  e.timer = e.def.steal?.fleeSec ?? 0;
}

/** 逃げる角度（まっすぐ離れる向きから、行き止まりのとき順に試す向き。ラジアン） */
const FLEE_TURNS = [0, 0.9, -0.9, 1.8, -1.8];

/** いちばん近いプレイヤーから離れるほうへ走る。行き止まりなら向きを変える */
export function stepFlee(e: EnemySim, dt: number, ctx: AiContext): void {
  const speed = e.def.steal?.fleeSpeed ?? e.def.chaseSpeed;
  let near: { x: number; z: number } | null = null;
  let nearDist = Infinity;
  for (const p of ctx.players) {
    if (p.hp <= 0) continue;
    const d = Math.hypot(p.x - e.x, p.z - e.z);
    if (d < nearDist) {
      near = p;
      nearDist = d;
    }
  }
  const away = near ? Math.atan2(e.x - near.x, e.z - near.z) : e.facing;
  const step = speed * dt;
  for (const turn of FLEE_TURNS) {
    const a = away + turn;
    const nx = e.x + Math.sin(a) * Math.max(step, PLAYER_RADIUS);
    const nz = e.z + Math.cos(a) * Math.max(step, PLAYER_RADIUS);
    if (!ctx.walkable(nx, nz)) continue;
    moveToward(e, e.x + Math.sin(a) * 10, e.z + Math.cos(a) * 10, step, 0, ctx.walkable);
    return;
  }
}
