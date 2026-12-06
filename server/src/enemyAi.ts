// 敵1体ぶんの動き（うろつく・気づいて追う・構えて体当たり／突進・離れすぎたら戻る）。server だけで使う

import {
  ENEMY_GIVE_UP_MULT,
  ENEMY_HIT_REACH,
  ENEMY_IDLE_MAX_SEC,
  ENEMY_IDLE_MIN_SEC,
  ENEMY_RETURN_SPEED_MULT,
  ENEMY_RETURN_TIMEOUT_SEC,
  ENEMY_SURROUND_ATTACK_RAD,
  PLAYER_RADIUS,
  type CombatStats,
  type CombatTarget,
  type EnemyAct,
  type EnemyDef,
  type EnemyKind,
  type WalkableFn,
} from "@mmorpg/shared";
import { moveToward } from "./enemyMove.js";

/**
 * 敵の考えている状態
 * - idle：止まっている　- wander：出現位置のまわりをうろつく　- chase：プレイヤーを追う
 * - windup：攻撃の構え　- dash：体当たり・突進　- recover：攻撃のあとのすき　- return：出現位置へ戻る
 */
export type AiState = "idle" | "wander" | "chase" | "windup" | "dash" | "recover" | "return";

/** server だけが持つ敵1体ぶんの情報 */
export interface EnemySim extends CombatTarget {
  id: string;
  kind: EnemyKind;
  def: EnemyDef;
  level: number;
  /** 群れの番号 */
  camp: number;
  /** 群れの中の持ち場の角度（ラジアン。囲む敵が回り込む向き） */
  slot: number;
  homeX: number;
  homeZ: number;
  homeFacing: number;
  facing: number;
  stats: CombatStats;
  hp: number;
  state: AiState;
  /** 今の状態の残り時間（秒） */
  timer: number;
  /** 追っているプレイヤーの id */
  targetId: string | null;
  /** うろつく先 */
  goalX: number;
  goalZ: number;
  /** 体当たり・突進の向きと、残りの距離（m）。当たったら止まる */
  dashDirX: number;
  dashDirZ: number;
  dashLeft: number;
  /** 広い突進（sweep）で、今の突進のあいだにもう当てたプレイヤー（1回の突進で同じ人に2度当てない） */
  dashHit: Set<string>;
  /** HP が 0 になってから戻ってくるまでの残り時間（秒）。生きている間は 0 */
  respawnLeft: number;
  /** 今の命のあいだにダメージを与えたプレイヤー（倒したときに経験値を配る） */
  attackers: Set<string>;
}

/** 敵が狙える相手（プレイヤー） */
export interface AiPlayer {
  id: string;
  x: number;
  z: number;
  hp: number;
}

/** 敵の動きの計算に必要なもの */
export interface AiContext {
  players: readonly AiPlayer[];
  walkable: WalkableFn;
  rng: () => number;
  /** 体当たり・突進がプレイヤーに当たった */
  hitPlayer: (enemy: EnemySim, player: AiPlayer) => void;
  /** 群れの仲間に、同じ相手を狙わせる */
  alertPack: (enemy: EnemySim, playerId: string) => void;
}

/** 見た目に使う、今の動き */
export function actOf(e: EnemySim): EnemyAct {
  switch (e.state) {
    case "idle":
      return "idle";
    case "wander":
    case "chase":
    case "return":
      return "move";
    default:
      return e.state;
  }
}

/** 止まって、しばらくしたらうろつく */
export function startIdle(e: EnemySim, rng: () => number): void {
  e.state = "idle";
  e.targetId = null;
  e.timer = ENEMY_IDLE_MIN_SEC + rng() * (ENEMY_IDLE_MAX_SEC - ENEMY_IDLE_MIN_SEC);
}

/** プレイヤーを狙う（止まっているか、うろついているときだけ。戻っている途中は狙わない） */
export function engage(e: EnemySim, playerId: string): boolean {
  if (e.hp <= 0 || e.def.aggroRange <= 0) return false;
  if (e.state !== "idle" && e.state !== "wander") return false;
  e.state = "chase";
  e.targetId = playerId;
  return true;
}

/** 決まった間隔で呼ぶ（dt は秒）。生きている敵だけに使う */
export function stepEnemy(e: EnemySim, dt: number, ctx: AiContext): void {
  const d = e.def;
  if (d.aggroRange <= 0 && d.walkSpeed <= 0) return;
  e.timer -= dt;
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
      if (t) e.facing = facingTo(e, t.x, t.z);
      if (e.timer <= 0) {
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
      dash(e, dt, ctx);
      return;
    case "recover":
      if (e.timer <= 0) e.state = "chase";
      return;
    case "return":
      if (moveToward(e, e.homeX, e.homeZ, d.chaseSpeed * ENEMY_RETURN_SPEED_MULT * dt, 0, ctx.walkable) || e.timer <= 0) {
        // 戻ったら、HP も元に戻す
        e.x = e.homeX;
        e.z = e.homeZ;
        e.hp = e.stats.maxHp;
        e.attackers.clear();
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
  const gap = Math.hypot(t.x - e.x, t.z - e.z) - e.radius - PLAYER_RADIUS;
  // 囲む敵は、自分の持ち場の近くまで回り込んでから構える
  if (gap <= d.attackRange && (!d.surround || Math.abs(slotDiff(e, t)) <= ENEMY_SURROUND_ATTACK_RAD)) {
    e.state = "windup";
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
  if (stop || blocked || e.dashLeft <= 1e-6) {
    e.state = "recover";
    e.timer = d.recoverSec;
  }
}

function startWander(e: EnemySim, ctx: AiContext): void {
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
