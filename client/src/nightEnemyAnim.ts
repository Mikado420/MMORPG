import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { ENEMY_DEFS, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import { NIGHT_ENEMY_ANIM as A } from "./sceneConfig";

const NIGHT_KINDS: readonly EnemyKind[] = ["shipwreck_ghost", "walking_scarecrow", "mischief_fairy", "skeleton_soldier"];

/** 夜の敵か（独自の動きをする） */
export function isNightEnemy(kind: EnemyKind): boolean {
  return NIGHT_KINDS.includes(kind);
}

/**
 * 夜の敵の動き（animateEnemy から呼ぶ。足元の位置と向きは置いてある）。hide は姿を消しているか（いたずら妖精）。
 * - 亡霊：ゆらゆら浮かび、構えるとのけぞり、触れるとき前へ伸びる
 * - カカシ：動かず、構えると体を反らして揺れ、弾を撃つとき前へ傾く
 * - 妖精：羽ばたいて飛び回る。姿を消しているあいだは、ときどき小さくちらつくだけ
 * - 骸骨兵：かたかた揺れて歩き、剣を振りかぶって斬る
 */
export function animateNightEnemy(mesh: AbstractMesh, kind: EnemyKind, act: EnemyAct, t: number, hide: boolean): void {
  const hover = ENEMY_DEFS[kind].flies?.hover ?? 0;
  if (kind === "shipwreck_ghost") {
    mesh.position.y += hover + Math.sin(t * A.ghostBobSpeed) * A.ghostBobHeight;
    if (act === "windup") mesh.rotation.x = -0.3;
    if (act === "dash") {
      mesh.rotation.x = 0.35;
      mesh.scaling.z = 1.25;
    }
    return;
  }
  if (kind === "mischief_fairy") {
    mesh.position.y += hover + Math.sin(t * A.fairyFlutterSpeed) * A.fairyFlutterHeight;
    mesh.rotation.z += Math.sin(t * A.fairyFlutterSpeed * 0.7) * 0.25;
    if (hide) {
      // 姿を消している：ときどき小さくちらつく
      const flash = Math.sin(t * A.fairyFlickerSpeed) > A.fairyFlickerLevel;
      mesh.scaling.setAll(0.6);
      mesh.setEnabled(flash);
    }
    return;
  }
  if (kind === "walking_scarecrow") {
    if (act === "windup") {
      mesh.rotation.x = -0.25;
      mesh.rotation.z += Math.sin(t * 40) * 0.06;
    } else if (act === "dash") {
      mesh.rotation.x = 0.25;
    } else {
      mesh.rotation.z += Math.sin(t * 1.6) * 0.04;
    }
    return;
  }
  // 骸骨兵
  switch (act) {
    case "move":
      mesh.position.y += Math.abs(Math.sin(t * A.skeletonStepSpeed)) * 0.07;
      mesh.rotation.z += Math.sin(t * A.skeletonStepSpeed) * 0.07;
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
      mesh.rotation.z += Math.sin(t * 2.2) * 0.03;
      return;
  }
}
