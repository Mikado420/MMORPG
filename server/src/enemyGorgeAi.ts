// 霧の渓谷の敵の特別な動き（D2）：ミストフェアリーの冷たい霧（動きを遅くする）、ミストドラゴンの尾の薙ぎ払い、岩トカゲの待ち伏せ。server だけで使う。
// 水晶スライムの魔法の跳ね返しは playerCombat.ts、ふつうの動きは enemyAi.ts

import { PLAYER_RADIUS } from "@mmorpg/shared";
import type { AiContext, EnemySim } from "./enemyTypes.js";

/**
 * 構えの最後に冷たい霧を吹く：まわり screech.range（m）の全員に小さなダメージを与え、動きを遅くする。
 * そのあと dashSec（秒）は動かない（dash の状態で待ち、終わったらすき（recover）に入る。待つのは stepSlam と同じ）
 */
export function startScreech(e: EnemySim, ctx: AiContext): void {
  const d = e.def;
  const s = d.screech!;
  for (const p of ctx.players) {
    if (p.hp <= 0 || Math.hypot(p.x - e.x, p.z - e.z) > s.range + PLAYER_RADIUS) continue;
    ctx.hitPlayer(e, p);
    ctx.slowPlayer(p.id, s.slowSec);
  }
  e.state = "dash";
  e.dashLeft = d.dashSec;
}

/** 岩に化けている敵が、近づいたプレイヤーを見つけたら正体を現す。現したら true（そのプレイヤーを追い始める） */
export function lookForAmbush(e: EnemySim, ctx: AiContext): boolean {
  const range = e.def.ambush!.revealRange;
  for (const p of ctx.players) {
    if (p.hp <= 0 || Math.hypot(p.x - e.x, p.z - e.z) > range + e.radius) continue;
    reveal(e, p.id);
    ctx.alertPack(e, p.id);
    return true;
  }
  return false;
}

/** 正体を現して、プレイヤーに飛びかかる（すぐ構える） */
export function reveal(e: EnemySim, playerId: string): void {
  e.hidden = false;
  e.state = "chase";
  e.targetId = playerId;
}

/** 岩に化ける（追うのをやめて戻ったとき・倒されて戻ってきたとき） */
export function disguise(e: EnemySim): void {
  e.hidden = !!e.def.ambush;
}

/**
 * 構えの最後に尾で薙ぎ払う：体のふちから tail.range（m）以内の全員にダメージを与え、体から遠ざかる向きへ
 * tail.knockback（m）はじく（入れない場所なら、入れる所まで距離を縮める）。そのあと dashSec（秒）は動かない
 */
export function startTail(e: EnemySim, ctx: AiContext): void {
  const d = e.def;
  const tail = d.tail!;
  for (const p of ctx.players) {
    const dist = Math.hypot(p.x - e.x, p.z - e.z);
    if (p.hp <= 0 || dist - e.radius - PLAYER_RADIUS > tail.range) continue;
    ctx.hitPlayer(e, p, tail.power);
    const dx = dist > 1e-6 ? (p.x - e.x) / dist : Math.sin(e.facing);
    const dz = dist > 1e-6 ? (p.z - e.z) / dist : Math.cos(e.facing);
    for (const k of [1, 0.75, 0.5, 0.25]) {
      const nx = p.x + dx * tail.knockback * k;
      const nz = p.z + dz * tail.knockback * k;
      if (!ctx.movePlayer(p.id, nx, nz)) continue;
      p.x = nx;
      p.z = nz;
      break;
    }
  }
  e.state = "dash";
  e.dashLeft = d.dashSec;
}
