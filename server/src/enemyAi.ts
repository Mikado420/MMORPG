// 敵1体ぶんの動き（うろつく・気づいて追う・構えて体当たり／突進・離れすぎたら戻る）。server だけで使う
// 飛び道具・回復・手下を呼ぶ・激昂は enemyCaveAi.ts、光線の薙ぎ払いは enemyRuinAi.ts、叩きつけは enemyForestAi.ts、声・待ち伏せは enemyGorgeAi.ts

import {
  ENEMY_GIVE_UP_MULT,
  ENEMY_HIT_REACH,
  ENEMY_IDLE_MAX_SEC,
  ENEMY_IDLE_MIN_SEC,
  ENEMY_RETURN_SPEED_MULT,
  ENEMY_RETURN_TIMEOUT_SEC,
  ENEMY_SURROUND_ATTACK_RAD,
  PLAYER_RADIUS,
  type EnemyAct,
} from "@mmorpg/shared";
import { finishHeal, restoreForm, retreat, startShot, stepShot, tickSkills, tryStartHeal } from "./enemyCaveAi.js";
import { stepPull } from "./enemyLakeAi.js";
import { startBeam, stepBeam } from "./enemyRuinAi.js";
import { startSlam, stepSlam } from "./enemyForestAi.js";
import { disguise, lookForAmbush, reveal, startScreech, startTail } from "./enemyGorgeAi.js";
import { stepFlee } from "./enemyNightAi.js";
import { moveToward } from "./enemyMove.js";
import type { AiContext, AiPlayer, EnemySim } from "./enemyTypes.js";

export type { AiContext, AiPlayer, AiState, EnemySim } from "./enemyTypes.js";

/** 見た目に使う、今の動き */
export function actOf(e: EnemySim): EnemyAct {
  switch (e.state) {
    case "idle":
      return "idle";
    case "wander":
    case "chase":
    case "return":
    case "flee":
      return "move";
    default:
      return e.state;
  }
}

/** 止まって、しばらくしたらうろつく */
export function startIdle(e: EnemySim, rng: () => number): void {
  e.state = "idle";
  e.tailing = false;
  e.targetId = null;
  e.timer = ENEMY_IDLE_MIN_SEC + rng() * (ENEMY_IDLE_MAX_SEC - ENEMY_IDLE_MIN_SEC);
}

/** プレイヤーを狙う（止まっているか、うろついているときだけ。戻っている途中は狙わない） */
export function engage(e: EnemySim, playerId: string): boolean {
  if (e.hp <= 0 || e.gone || e.def.aggroRange <= 0) return false;
  // 岩に化けている敵は、気づかれたら正体を現す
  if (e.hidden) {
    reveal(e, playerId);
    return true;
  }
  if (e.state !== "idle" && e.state !== "wander") return false;
  e.state = "chase";
  e.targetId = playerId;
  return true;
}

/** 挑発：狙いを、その人に向ける（動いている敵だけ。攻撃の最中・戻っている途中は変えない） */
export function taunt(e: EnemySim, playerId: string): void {
  if (e.hp <= 0 || e.gone || e.def.aggroRange <= 0) return;
  if (engage(e, playerId)) return;
  if (e.state === "chase") e.targetId = playerId;
}

/** 決まった間隔で呼ぶ（dt は秒）。生きている敵だけに使う */
export function stepEnemy(e: EnemySim, dt: number, ctx: AiContext): void {
  const d = e.def;
  if (e.discordLeft > 0) e.discordLeft = Math.max(0, e.discordLeft - dt);
  if (d.aggroRange <= 0 && d.walkSpeed <= 0) return;
  // 罠にかかっているあいだは、動きも攻撃もできない（狩人の設置罠）
  if (e.rootLeft > 0) {
    e.rootLeft = Math.max(0, e.rootLeft - dt);
    return;
  }
  // 水槍で遅くなっているあいだは、動きも構えも遅い
  if (e.slowLeft > 0) {
    e.slowLeft = Math.max(0, e.slowLeft - dt);
    dt *= e.slowMult;
  }
  e.timer -= dt;
  // 森の番人：苔で少しずつ回復する
  if (d.regen && e.hp < e.stats.maxHp) {
    e.regenAcc += e.stats.maxHp * d.regen.ratioPerSec * dt;
    const n = Math.floor(e.regenAcc);
    e.regenAcc -= n;
    e.hp = Math.min(e.stats.maxHp, e.hp + n);
  }
  tickSkills(e, dt, ctx);
  // 岩に化けているあいだは動かず、近づかれたら正体を現す
  if (e.hidden) {
    lookForAmbush(e, ctx);
    return;
  }
  switch (e.state) {
    case "idle":
      if (!lookForPlayer(e, ctx) && e.timer <= 0) startWander(e, ctx);
      return;
    case "wander":
      if (lookForPlayer(e, ctx)) return;
      if (moveToward(e, e.goalX, e.goalZ, d.walkSpeed * dt, 0, ctx.walkable) || e.timer <= 0) startIdle(e, ctx.rng);
      return;
    case "chase":
      chase(e, dt, ctx);
      return;
    case "windup": {
      const t = targetOf(e, ctx);
      // 光線・叩きつけは、構えのはじめの向きのまま放つ（構えを見て、横や後ろへ回る・離れれば当たらない）
      if (e.tailing) {
        if (e.timer <= 0) startTail(e, ctx);
        return;
      }
      if (t && !e.healTargetId && !d.beam && !d.slam && !d.lockAim) e.facing = facingTo(e, t.x, t.z);
      if (e.timer <= 0 && e.healTargetId) finishHeal(e, ctx);
      else if (e.timer <= 0 && d.shot) startShot(e);
      else if (e.timer <= 0 && d.beam) startBeam(e);
      else if (e.timer <= 0 && d.slam) startSlam(e, ctx);
      else if (e.timer <= 0 && d.screech) startScreech(e, ctx);
      else if (e.timer <= 0) {
        // 構えの最後に向きを決めて飛び出す（そのあとは曲がらないので、横へ避けられる）
        e.state = "dash";
        e.dashDirX = Math.sin(e.facing);
        e.dashDirZ = Math.cos(e.facing);
        e.dashLeft = d.dashDistance;
        e.dashHit.clear();
      }
      return;
    }
    case "dash":
      if (d.shot) stepShot(e, dt, ctx);
      else if (d.beam) stepBeam(e, dt, ctx);
      else if (d.slam || d.screech || e.tailing) stepSlam(e, dt);
      else dash(e, dt, ctx);
      return;
    case "recover":
      if (e.pullId) stepPull(e, dt, ctx);
      if (e.timer <= 0) {
        e.state = "chase";
        e.tailing = false;
        e.pullId = null;
      }
      return;
    case "flee":
      stepFlee(e, dt, ctx);
      return;
    case "return":
      if (moveToward(e, e.homeX, e.homeZ, d.chaseSpeed * ENEMY_RETURN_SPEED_MULT * dt, 0, ctx.walkable) || e.timer <= 0) {
        // 戻ったら、HP も元に戻す
        e.x = e.homeX;
        e.z = e.homeZ;
        e.hp = e.stats.maxHp;
        e.attackers.clear();
        restoreForm(e);
        disguise(e);
        startIdle(e, ctx.rng);
      }
      return;
  }
}

/** 近くのプレイヤーに気づいたら追い始める（群れなら仲間も呼ぶ） */
function lookForPlayer(e: EnemySim, ctx: AiContext): boolean {
  const d = e.def;
  if (d.aggroRange <= 0) return false;
  let best: AiPlayer | null = null;
  let bestDist = d.aggroRange;
  for (const p of ctx.players) {
    if (p.hp <= 0) continue;
    const dist = Math.hypot(p.x - e.x, p.z - e.z);
    // 出現位置から離れすぎた所にいる相手は追わない（追ってすぐ戻るのをくり返さないため）
    if (dist > bestDist || Math.hypot(p.x - e.homeX, p.z - e.homeZ) > d.leashRange) continue;
    best = p;
    bestDist = dist;
  }
  if (!best) return false;
  engage(e, best.id);
  ctx.alertPack(e, best.id);
  return true;
}

function chase(e: EnemySim, dt: number, ctx: AiContext): void {
  const d = e.def;
  const t = targetOf(e, ctx);
  const fromHome = Math.hypot(e.x - e.homeX, e.z - e.homeZ);
  if (!t || fromHome > d.leashRange || Math.hypot(t.x - e.x, t.z - e.z) > d.aggroRange * ENEMY_GIVE_UP_MULT) {
    startReturn(e);
    return;
  }
  e.facing = facingTo(e, t.x, t.z);
  // 呪術師は傷ついた仲間の回復を先にする。弓兵・呪術師は近づかれたら下がる
  if (tryStartHeal(e, ctx) || retreat(e, t, dt, ctx)) return;
  const gap = Math.hypot(t.x - e.x, t.z - e.z) - e.radius - PLAYER_RADIUS;
  // 尾のある敵は、近くに人がいると、急降下より先に尾で薙ぎ払う
  if (d.tail && ctx.players.some((p) => p.hp > 0 && Math.hypot(p.x - e.x, p.z - e.z) - e.radius - PLAYER_RADIUS <= d.tail!.range)) {
    e.state = "windup";
    e.tailing = true;
    e.timer = d.tail.windupSec;
    return;
  }
  // 囲む敵は、自分の持ち場の近くまで回り込んでから構える
  if (gap <= d.attackRange && (!d.surround || Math.abs(slotDiff(e, t)) <= ENEMY_SURROUND_ATTACK_RAD)) {
    e.state = "windup";
    e.tailing = false;
    e.timer = d.windupSec;
    return;
  }
  if (d.surround) {
    const [gx, gz] = surroundPoint(e, t, d.surround, d.attackRange * 0.5);
    if (ctx.walkable(gx, gz)) {
      moveToward(e, gx, gz, d.chaseSpeed * dt, 0, ctx.walkable);
      return;
    }
  }
  moveToward(e, t.x, t.z, d.chaseSpeed * dt, e.radius + PLAYER_RADIUS, ctx.walkable);
}

/**
 * 囲む敵が向かう点：相手のまわりの円の上で、今いる向きから持ち場（slot）の向きへ maxTurn だけ回った所。
 * 円の半径は、体が触れる距離に gap を足したもの。少しずつ回り込みながら近づき、群れが相手を囲む
 */
export function surroundPoint(e: EnemySim, t: { x: number; z: number }, maxTurn: number, gap: number): [number, number] {
  const diff = slotDiff(e, t);
  const a = Math.atan2(e.x - t.x, e.z - t.z) + Math.max(-maxTurn, Math.min(maxTurn, diff));
  const dist = Math.hypot(e.x - t.x, e.z - t.z);
  const ring = e.radius + PLAYER_RADIUS + gap;
  // 遠いうちは近づくことを優先し、近づくほど円にそって回る
  const r = Math.max(ring, dist - 2.5);
  return [t.x + Math.sin(a) * r, t.z + Math.cos(a) * r];
}

/**
 * 体当たり・突進。ふつうは最初に触れたプレイヤー1人に当たり、そこで止まる。
 * 広い突進（sweep）は、通り道の広い幅にいる全員に1回ずつ当たり、最後まで走り抜ける
 */
function dash(e: EnemySim, dt: number, ctx: AiContext): void {
  const d = e.def;
  const step = Math.min(e.dashLeft, (d.dashDistance / d.dashSec) * dt);
  const nx = e.x + e.dashDirX * step;
  const nz = e.z + e.dashDirZ * step;
  const blocked = !ctx.walkable(nx, nz);
  if (!blocked) {
    e.x = nx;
    e.z = nz;
  }
  e.dashLeft -= step;
  const reach = e.radius + PLAYER_RADIUS + ENEMY_HIT_REACH + (d.sweep ?? 0);
  let stop = false;
  if (d.sweep) {
    for (const p of ctx.players) {
      if (p.hp <= 0 || e.dashHit.has(p.id) || Math.hypot(p.x - e.x, p.z - e.z) > reach) continue;
      e.dashHit.add(p.id);
      ctx.hitPlayer(e, p);
    }
  } else {
    const hit = ctx.players.find((p) => p.hp > 0 && Math.hypot(p.x - e.x, p.z - e.z) <= reach);
    if (hit) ctx.hitPlayer(e, hit);
    stop = !!hit;
  }
  // 当たったときに別の状態（盗んで逃げる）へ移っていたら、そのままにする
  if (e.state === "dash" && (stop || blocked || e.dashLeft <= 1e-6)) {
    e.state = "recover";
    e.timer = d.recoverSec;
  }
}

function startWander(e: EnemySim, ctx: AiContext): void {
  // 動かない敵（動くカカシ）はうろつかない
  if (e.def.walkSpeed <= 0) {
    startIdle(e, ctx.rng);
    return;
  }
  const a = ctx.rng() * Math.PI * 2;
  const r = Math.sqrt(ctx.rng()) * e.def.wanderRadius;
  const gx = e.homeX + Math.sin(a) * r;
  const gz = e.homeZ + Math.cos(a) * r;
  if (!ctx.walkable(gx, gz)) {
    startIdle(e, ctx.rng);
    return;
  }
  e.state = "wander";
  e.goalX = gx;
  e.goalZ = gz;
  e.timer = Math.hypot(gx - e.x, gz - e.z) / e.def.walkSpeed + 2;
}

function startReturn(e: EnemySim): void {
  e.state = "return";
  e.tailing = false;
  e.targetId = null;
  e.timer = ENEMY_RETURN_TIMEOUT_SEC;
}

/** 相手から見た今の向きと、持ち場の向きの差（ラジアン。-π〜π） */
function slotDiff(e: EnemySim, t: { x: number; z: number }): number {
  const diff = e.slot - Math.atan2(e.x - t.x, e.z - t.z);
  return Math.atan2(Math.sin(diff), Math.cos(diff));
}

function targetOf(e: EnemySim, ctx: AiContext): AiPlayer | undefined {
  return ctx.players.find((p) => p.id === e.targetId && p.hp > 0);
}

function facingTo(e: EnemySim, tx: number, tz: number): number {
  return Math.atan2(tx - e.x, tz - e.z);
}
