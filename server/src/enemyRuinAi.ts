// 湖底の遺跡の敵の特別な動き（C6）：遺跡の番人の光線の薙ぎ払い。server だけで使う。
// 床の仕掛けは部屋の仕組みとして ruinSim.ts で動かす。ふつうの動きは enemyAi.ts

import { PLAYER_RADIUS, beamOffset } from "@mmorpg/shared";
import type { AiContext, EnemySim } from "./enemyTypes.js";

/** -π〜π に直す */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** 構えの最後に、光線の薙ぎ払いを始める（向きは構えのはじめに決めたまま） */
export function startBeam(e: EnemySim): void {
  e.state = "dash";
  e.dashLeft = e.def.dashSec;
  e.dashHit.clear();
}

/**
 * 光線を進める。前の回から今の回までに光線が通った扇の中にいる人に、1回ずつ当てる。
 * 光線が左の端まで行ったら、すき（recover）に入る（背中の弱点が出る）
 */
export function stepBeam(e: EnemySim, dt: number, ctx: AiContext): void {
  const d = e.def;
  const beam = d.beam!;
  const total = Math.max(1e-3, d.dashSec);
  const before = beamOffset(beam.arcDeg, 1 - e.dashLeft / total);
  e.dashLeft = Math.max(0, e.dashLeft - dt);
  const after = beamOffset(beam.arcDeg, 1 - e.dashLeft / total);
  const reach = e.radius + beam.range;
  for (const p of ctx.players) {
    if (p.hp <= 0 || e.dashHit.has(p.id)) continue;
    const dist = Math.hypot(p.x - e.x, p.z - e.z);
    if (dist - PLAYER_RADIUS > reach) continue;
    // 体の幅のぶん、少し広く見る
    const widen = dist > PLAYER_RADIUS ? Math.asin(PLAYER_RADIUS / dist) : Math.PI;
    const rel = wrap(Math.atan2(p.x - e.x, p.z - e.z) - e.facing);
    if (rel > before + widen || rel < after - widen) continue;
    e.dashHit.add(p.id);
    ctx.hitPlayer(e, p);
  }
  if (e.dashLeft <= 1e-6) {
    e.state = "recover";
    e.timer = d.recoverSec;
  }
}
