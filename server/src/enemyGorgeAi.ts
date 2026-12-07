// 霧の渓谷の敵の特別な動き（D2）：ハーピーの声（動きを遅くする）と、岩トカゲの待ち伏せ。server だけで使う。
// 魔晶スライムの魔法の跳ね返しは playerCombat.ts、ふつうの動きは enemyAi.ts

import { PLAYER_RADIUS } from "@mmorpg/shared";
import type { AiContext, EnemySim } from "./enemyTypes.js";

/**
 * 構えの最後に声を出す：まわり screech.range（m）の全員に小さなダメージを与え、動きを遅くする。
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
