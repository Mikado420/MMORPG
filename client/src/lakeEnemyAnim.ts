import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { ENEMY_DEFS, LAKE_LEVEL, inLakeWater, isSubmerged, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import { LAKE_ENEMY_ANIM as A } from "./lake/lakeConfig";

/** 鏡の湖の敵か */
export function isLakeEnemy(kind: EnemyKind): boolean {
  return kind === "lake_frog" || kind === "giant_catfish" || kind === "water_spirit";
}

/**
 * 湖の敵の動き（animateEnemy から呼ぶ。足元の位置と向きは置いてある）。
 * x, z は足元の位置、t は動き始めてからの時間（秒）
 */
export function animateLakeEnemy(mesh: AbstractMesh, kind: EnemyKind, act: EnemyAct, t: number, x: number, z: number): void {
  if (kind === "lake_frog") animateFrog(mesh, act, t);
  else if (kind === "giant_catfish") animateCatfish(mesh, act, t, x, z);
  else animateSpirit(mesh, act, t);
}

/** 湖ガエル：跳ねて進み、構えるとのどをふくらませ、舌をのばすと前へ身を乗り出す */
function animateFrog(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  switch (act) {
    case "move": {
      const hop = Math.abs(Math.sin(t * A.frogHopSpeed));
      mesh.position.y += hop * A.frogHopHeight;
      mesh.rotation.x = -hop * 0.2;
      return;
    }
    case "windup":
      mesh.scaling.set(1.12 + Math.sin(t * 30) * 0.04, 0.9, 1.05);
      return;
    case "dash":
      mesh.rotation.x = 0.15;
      mesh.scaling.z = 1.15;
      return;
    case "recover":
      mesh.scaling.y = 0.95;
      return;
    case "idle":
      // のどがゆっくりふくらむ
      mesh.scaling.x = 1 + Math.max(0, Math.sin(t * 2.4)) * 0.05;
      return;
  }
}

/**
 * 湖の大ナマズ：水の中に潜っているあいだは、水面の下にうすく影が見えるだけ。
 * 構えると水面に背を出し、体当たりで水から飛び出す
 */
function animateCatfish(mesh: AbstractMesh, act: EnemyAct, t: number, x: number, z: number): void {
  const water = inLakeWater(x, z);
  if (isSubmerged(ENEMY_DEFS.giant_catfish, act, x, z)) {
    mesh.position.y = LAKE_LEVEL - A.catfishDepth + Math.sin(t * 1.5) * 0.08;
    mesh.rotation.z = Math.sin(t * 2) * 0.05;
    return;
  }
  switch (act) {
    case "windup":
      if (water) mesh.position.y = LAKE_LEVEL - A.catfishSurface;
      mesh.rotation.x = -0.25;
      mesh.position.x += Math.sin(t * 40) * 0.05;
      return;
    case "dash":
      mesh.position.y += A.catfishLeap * Math.abs(Math.sin(t * 6));
      mesh.rotation.x = 0.2;
      mesh.scaling.z = 1.1;
      return;
    case "recover":
      // 陸に上がってばたつく（すき）
      mesh.rotation.z = Math.sin(t * 14) * 0.18;
      return;
    case "move":
      mesh.rotation.z = Math.sin(t * 6) * 0.12;
      return;
    case "idle":
      return;
  }
}

/** 水の精：いつも宙に浮かび、上下にゆれる。構えると光る玉を前へ掲げるように体を反らす */
function animateSpirit(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  mesh.position.y += A.spiritHover + Math.sin(t * A.spiritBobSpeed) * A.spiritBob;
  mesh.rotation.y += Math.sin(t * 0.8) * 0.15;
  if (act === "windup") {
    mesh.rotation.x = -0.25;
    mesh.scaling.setAll(1 + Math.sin(t * 20) * 0.04);
  } else if (act === "dash") {
    mesh.rotation.x = 0.15;
  }
}

/** 水の中に潜っていて、HP のバーや攻撃の対象にしない敵か */
export function hiddenUnderWater(kind: EnemyKind, act: EnemyAct, x: number, z: number): boolean {
  return isSubmerged(ENEMY_DEFS[kind], act, x, z);
}
