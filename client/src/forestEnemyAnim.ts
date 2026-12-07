import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { EnemyAct, EnemyKind } from "@mmorpg/shared";
import { FOREST_ENEMY_ANIM as A } from "./forest/forestConfig";

/** 古樹の森の敵のうち、独自の動きをするもの（毒キノコ人・樹人。森狼は四つ足の動きを使う） */
export function isForestEnemy(kind: EnemyKind): boolean {
  return kind === "poison_shroom" || kind === "treant";
}

/** 森の敵の動き（animateEnemy から呼ぶ。足元の位置と向きは置いてある） */
export function animateForestEnemy(mesh: AbstractMesh, kind: EnemyKind, act: EnemyAct, t: number): void {
  if (kind === "poison_shroom") animateShroom(mesh, act, t);
  else animateTreant(mesh, act, t);
}

/** 毒キノコ人：左右によちよち歩き、構えると傘をふくらませ、体当たりで前へ倒れこむ */
function animateShroom(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  switch (act) {
    case "move":
      mesh.rotation.z += Math.sin(t * A.shroomWaddleSpeed) * A.shroomWaddle;
      mesh.position.y += Math.abs(Math.sin(t * A.shroomWaddleSpeed)) * 0.06;
      return;
    case "windup":
      mesh.scaling.set(1.12 + Math.sin(t * 30) * 0.03, 0.9, 1.12);
      mesh.rotation.x = -0.2;
      return;
    case "dash":
      mesh.rotation.x = 0.45;
      return;
    case "recover":
      mesh.rotation.x = 0.15;
      mesh.scaling.y = 0.95;
      return;
    case "idle":
      mesh.scaling.y = 1 + Math.sin(t * 2) * 0.03;
      return;
  }
}

/** 樹人：重く揺れて歩き、構えると後ろへ反って腕を振り上げ、叩きつけで前へ大きく倒れこむ */
function animateTreant(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  switch (act) {
    case "move":
      mesh.rotation.z += Math.sin(t * A.treantStepSpeed) * 0.05;
      mesh.position.y += Math.abs(Math.sin(t * A.treantStepSpeed)) * 0.08;
      return;
    case "windup":
      mesh.rotation.x = -0.28;
      mesh.position.x += Math.sin(t * 40) * 0.03;
      return;
    case "dash":
      mesh.rotation.x = 0.32;
      mesh.position.y -= 0.15;
      return;
    case "recover":
      mesh.rotation.x = 0.12;
      return;
    case "idle":
      mesh.rotation.z += Math.sin(t * 0.8) * 0.015;
      return;
  }
}
