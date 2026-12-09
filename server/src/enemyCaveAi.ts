// 洞窟の敵の特別な動き（B7）：飛び道具（弓兵の矢・呪術師の闇の弾）、近づかれたら下がる、
// 仲間の回復（呪術師）、手下を呼ぶ・激昂（ゴブリンロード）。server だけで使う。ふつうの動きは enemyAi.ts

import { PLAYER_RADIUS, type EnemyDef, type WalkableFn } from "@mmorpg/shared";
import { startPull } from "./enemyLakeAi.js";
import { moveToward } from "./enemyMove.js";
import type { AiContext, AiPlayer, EnemySim } from "./enemyTypes.js";

/** 戦っている（狙う相手がいる）状態か */
function fighting(e: EnemySim): boolean {
  return e.state === "chase" || e.state === "windup" || e.state === "dash" || e.state === "recover";
}

/**
 * 毎回の計算のはじめに呼ぶ。回復・手下を呼ぶまでの時間を減らし、
 * 手下を呼ぶ敵は、戦っているあいだ時間が来るたびに手下を呼ぶ
 */
export function tickSkills(e: EnemySim, dt: number, ctx: AiContext): void {
  if (e.skillTimer > 0) e.skillTimer = Math.max(0, e.skillTimer - dt);
  const s = e.def.summon;
  if (!s || !fighting(e) || e.skillTimer > 0) return;
  e.skillTimer = s.everySec;
  ctx.summon(e);
}

/**
 * 傷ついた仲間（自分も含む）が回復の届く所にいれば、回復の構えに入る。入ったら true
 */
export function tryStartHeal(e: EnemySim, ctx: AiContext): boolean {
  const h = e.def.heal;
  if (!h || e.skillTimer > 0) return false;
  let best: EnemySim | null = null;
  for (const a of ctx.allies) {
    if (a.hp <= 0 || a.hp >= a.stats.maxHp * h.below) continue;
    if (Math.hypot(a.x - e.x, a.z - e.z) > h.range) continue;
    // いちばん減っている仲間を先に回復する
    if (!best || a.hp / a.stats.maxHp < best.hp / best.stats.maxHp) best = a;
  }
  if (!best) return false;
  e.state = "windup";
  e.timer = e.def.windupSec;
  e.healTargetId = best.id;
  if (best !== e) e.facing = Math.atan2(best.x - e.x, best.z - e.z);
  return true;
}

/** 回復の構えの最後に、仲間を回復する（倒れていたり、離れすぎていたら何もしない） */
export function finishHeal(e: EnemySim, ctx: AiContext): void {
  const h = e.def.heal;
  const target = ctx.allies.find((a) => a.id === e.healTargetId);
  e.healTargetId = null;
  e.state = "recover";
  e.timer = e.def.recoverSec;
  if (!h || !target || target.hp <= 0 || Math.hypot(target.x - e.x, target.z - e.z) > h.range * 1.5) return;
  const amount = Math.min(target.stats.maxHp - target.hp, Math.round(target.stats.maxHp * h.ratio));
  e.skillTimer = h.cooldownSec;
  if (amount <= 0) return;
  target.hp += amount;
  ctx.healed(e, target, amount);
}

/** 構えの最後に、向いている方へ弾を放つ（撃った敵は弾が消えるまで動かない） */
export function startShot(e: EnemySim): void {
  e.state = "dash";
  e.shotX = e.x;
  e.shotZ = e.z;
  e.dashDirX = Math.sin(e.facing);
  e.dashDirZ = Math.cos(e.facing);
  e.dashLeft = e.def.dashDistance;
}

/** 弾を進める。壁に当たるか、飛びきるか、最初に触れたプレイヤーに当たったら消える（舌なら、当たった人を引き寄せる） */
export function stepShot(e: EnemySim, dt: number, ctx: AiContext): void {
  const d = e.def;
  const step = Math.min(e.dashLeft, (d.dashDistance / d.dashSec) * dt);
  e.shotX += e.dashDirX * step;
  e.shotZ += e.dashDirZ * step;
  e.dashLeft -= step;
  const reach = PLAYER_RADIUS + (d.shot?.width ?? 0);
  const hit = ctx.players.find((p) => p.hp > 0 && Math.hypot(p.x - e.shotX, p.z - e.shotZ) <= reach);
  if (hit) {
    ctx.hitPlayer(e, hit);
    startPull(e, hit);
  }
  if (hit || !ctx.walkable(e.shotX, e.shotZ) || e.dashLeft <= 1e-6) {
    e.state = "recover";
    e.timer = d.recoverSec;
  }
}

/**
 * 近づかれすぎたら、相手から離れる方へ下がる。下がれたら true（壁ぎわで下がれないときは false で、そのまま撃つ）
 */
export function retreat(e: EnemySim, t: AiPlayer, dt: number, ctx: AiContext): boolean {
  const keep = e.def.keepAway;
  if (!keep) return false;
  const dist = Math.hypot(t.x - e.x, t.z - e.z);
  if (dist >= keep || dist < 1e-6) return false;
  const facing = e.facing;
  const step = e.def.chaseSpeed * dt;
  const before = { x: e.x, z: e.z };
  moveToward(e, e.x - ((t.x - e.x) / dist) * 3, e.z - ((t.z - e.z) / dist) * 3, step, 0, ctx.walkable);
  // 下がるときも、相手のほうを向いたまま
  e.facing = facing;
  return Math.hypot(e.x - before.x, e.z - before.z) > step * 0.3;
}

/** 激昂したときの動きの決まり（元の決まりから作る） */
function enragedDef(base: EnemyDef): EnemyDef {
  const r = base.enrage!;
  return {
    ...base,
    walkSpeed: base.walkSpeed * r.speedMult,
    chaseSpeed: base.chaseSpeed * r.speedMult,
    windupSec: base.windupSec * r.windupMult,
    recoverSec: base.recoverSec * r.windupMult,
    power: base.power * r.powerMult,
  };
}

/** HP が減っていたら激昂させる。今回はじめて激昂したら true（呼ぶ側で手下を呼ぶ） */
export function enrage(e: EnemySim): boolean {
  const r = e.baseDef.enrage;
  if (!r || e.enraged || e.hp <= 0 || e.hp > e.stats.maxHp * r.hpRatio) return false;
  e.enraged = true;
  e.def = enragedDef(e.baseDef);
  return true;
}

/** 出現位置に戻って HP が満ちたら、激昂をやめる */
export function restoreForm(e: EnemySim): void {
  e.enraged = false;
  e.def = e.baseDef;
  if (e.baseDef.summon) e.skillTimer = e.baseDef.summon.everySec / 2;
}

/** 手下を呼ぶ場所（呼ぶ敵のまわり。入れない場所なら呼ぶ敵の位置） */
export function summonSpots(from: EnemySim, n: number, rng: () => number, walkable: WalkableFn): Array<[number, number]> {
  const spots: Array<[number, number]> = [];
  const r = from.radius + 1.5;
  for (let i = 0; i < n; i++) {
    const a = from.facing + Math.PI + (i - (n - 1) / 2) * 0.9 + (rng() - 0.5) * 0.3;
    const x = from.x + Math.sin(a) * r;
    const z = from.z + Math.cos(a) * r;
    spots.push(walkable(x, z) ? [x, z] : [from.x, from.z]);
  }
  return spots;
}
