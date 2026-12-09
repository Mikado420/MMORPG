import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { EnemyAct, EnemyKind } from "@mmorpg/shared";
import { animateForestEnemy, isForestEnemy } from "./forestEnemyAnim";
import { animateGorgeEnemy, isGorgeEnemy } from "./gorgeEnemyAnim";
import { animateLakeEnemy, isLakeEnemy } from "./lakeEnemyAnim";
import { animateNightEnemy, isNightEnemy } from "./nightEnemyAnim";
import { animateRuinEnemy, isRuinEnemy } from "./ruinEnemyAnim";
import { COMBAT_UI, ENEMY_ANIM } from "./sceneConfig";

/** 見た目の動きに使う、敵1体ぶんの状態 */
export interface AnimState {
  /** 動き始めてからの時間（秒。跳ねる動きなどに使う） */
  time: number;
  /** 当たって揺れている残り時間（秒） */
  shake: number;
  /** 倒れ具合（0：立っている〜1：倒れて消えた） */
  down: number;
  /** 岩に化けているか（岩トカゲ。見た目を岩にする） */
  hide?: boolean;
  /** 尾の薙ぎ払いを構えているか（ミストドラゴン） */
  tail?: boolean;
}

/**
 * 敵の見た目を、今の動き（act）に合わせて動かす。
 * x, z, ground は足元の位置。alive が false なら倒れていく（かかしは後ろへ倒れ、ほかは縮んで消える）
 */
export function animateEnemy(
  mesh: AbstractMesh,
  kind: EnemyKind,
  act: EnemyAct,
  s: AnimState,
  x: number,
  z: number,
  ground: number,
  facing: number,
  alive: boolean,
  dt: number,
): void {
  s.time += dt;
  s.shake = Math.max(0, s.shake - dt);
  const goal = alive ? 0 : 1;
  const speed = kind === "scarecrow" ? 4 : 1 / ENEMY_ANIM.deathSec;
  s.down += Math.sign(goal - s.down) * Math.min(Math.abs(goal - s.down), dt * speed);
  const wobble = s.shake > 0 ? Math.sin(s.shake * 60) * 0.12 * (s.shake / COMBAT_UI.hitShakeSec) : 0;

  mesh.position.set(x, ground, z);
  mesh.rotation.set(0, facing, wobble);
  mesh.scaling.set(1, 1, 1);

  if (kind === "scarecrow") {
    mesh.rotation.x = -COMBAT_UI.downTilt * s.down;
    return;
  }
  // 倒れたら、つぶれながら沈んで消える
  if (s.down > 0) {
    const k = 1 - s.down;
    mesh.setEnabled(k > 0.01);
    mesh.scaling.set(1 + s.down * 0.3, Math.max(0.01, k), 1 + s.down * 0.3);
    return;
  }
  mesh.setEnabled(true);

  if (kind === "slime") animateSlime(mesh, act, s.time);
  else if (kind === "rabbit") animateRabbit(mesh, act, s.time);
  else if (kind === "goblin" || kind === "goblin_archer" || kind === "goblin_shaman") animateGoblin(mesh, act, s.time);
  else if (kind === "goblin_chief") animateGoblin(mesh, act, s.time * 0.6);
  else if (isLakeEnemy(kind)) animateLakeEnemy(mesh, kind, act, s.time, x, z);
  else if (isRuinEnemy(kind)) animateRuinEnemy(mesh, kind, act, s.time);
  else if (isForestEnemy(kind)) animateForestEnemy(mesh, kind, act, s.time);
  else if (isNightEnemy(kind)) animateNightEnemy(mesh, kind, act, s.time, !!s.hide);
  else if (isGorgeEnemy(kind)) animateGorgeEnemy(mesh, kind, act, s.time, !!s.hide, !!s.tail);
  else animateBeast(mesh, act, s.time, kind === "boar_king" ? 0.6 : 1);
}

/** 四つ足（ハウンド・ワイルドボア・キングボア・ウッドハウンド）：走ると上下に揺れ、構えると頭を下げて前足で地面をかく。slow が小さいほど（大きい体）揺れがゆっくり */
function animateBeast(mesh: AbstractMesh, act: EnemyAct, t: number, slow: number): void {
  switch (act) {
    case "move":
      mesh.position.y += Math.abs(Math.sin(t * ENEMY_ANIM.beastTrotSpeed * slow)) * ENEMY_ANIM.beastTrotHeight / slow;
      mesh.rotation.x = Math.sin(t * ENEMY_ANIM.beastTrotSpeed * slow) * 0.04;
      return;
    case "windup":
      mesh.rotation.x = 0.22;
      mesh.position.x += Math.sin(t * 40 * slow) * 0.05 / slow;
      mesh.scaling.y = 0.92;
      return;
    case "dash":
      mesh.rotation.x = 0.12;
      mesh.position.y += Math.abs(Math.sin(t * 30 * slow)) * 0.1 / slow;
      mesh.scaling.z = 1.12;
      return;
    case "recover":
      mesh.rotation.x = -0.1;
      return;
    case "idle":
      mesh.position.y += Math.max(0, Math.sin(t * 1.5)) * 0.02;
      return;
  }
}

/** ゴブリン：左右に揺れて歩き、構えると棍棒を振りかぶる（体を反らす） */
function animateGoblin(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  switch (act) {
    case "move":
      mesh.position.y += Math.abs(Math.sin(t * ENEMY_ANIM.goblinStepSpeed)) * 0.08;
      mesh.rotation.z += Math.sin(t * ENEMY_ANIM.goblinStepSpeed) * 0.08;
      return;
    case "windup":
      mesh.rotation.x = -0.35;
      return;
    case "dash":
      mesh.rotation.x = 0.4;
      return;
    case "recover":
      mesh.rotation.x = 0.15;
      return;
    case "idle":
      mesh.scaling.y = 1 + Math.sin(t * 2.5) * 0.02;
      return;
  }
}

function animateSlime(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  switch (act) {
    case "move": {
      const hop = Math.abs(Math.sin(t * ENEMY_ANIM.slimeHopSpeed));
      mesh.position.y += hop * ENEMY_ANIM.slimeHopHeight;
      mesh.scaling.set(1 - hop * 0.08, 0.85 + hop * 0.25, 1 - hop * 0.08);
      return;
    }
    case "windup": {
      // ぐっと縮んで、ぷるぷる震える（体当たりの合図）
      const shiver = Math.sin(t * 50) * 0.04;
      mesh.scaling.set(1.25 + shiver, 0.6, 1.25 - shiver);
      return;
    }
    case "dash":
      mesh.position.y += 0.3;
      mesh.scaling.set(0.85, 1.15, 1.25);
      return;
    case "recover":
      mesh.scaling.set(1.1, 0.9, 1.1);
      return;
    case "idle": {
      const b = Math.sin(t * 3) * 0.04;
      mesh.scaling.set(1 - b, 1 + b, 1 - b);
      return;
    }
  }
}

function animateRabbit(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  switch (act) {
    case "move":
      mesh.position.y += Math.abs(Math.sin(t * ENEMY_ANIM.rabbitHopSpeed)) * ENEMY_ANIM.rabbitHopHeight;
      return;
    case "windup":
      // 頭を下げて角を向け、後ろ足で地面をかく（突進の合図）
      mesh.rotation.x = 0.35;
      mesh.scaling.y = 0.85;
      mesh.position.x += Math.sin(t * 45) * 0.04;
      return;
    case "dash":
      mesh.rotation.x = 0.25;
      mesh.position.y += 0.12;
      mesh.scaling.z = 1.2;
      return;
    case "recover":
      mesh.rotation.x = -0.15;
      return;
    case "idle":
      // ときどき耳をぴくりとさせるように、少しだけ上下する
      mesh.position.y += Math.max(0, Math.sin(t * 2)) * 0.03;
      return;
  }
}
