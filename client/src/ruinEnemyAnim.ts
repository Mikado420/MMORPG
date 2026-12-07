import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { EnemyAct, EnemyKind } from "@mmorpg/shared";

/** 湖底の遺跡の敵（石の体）か */
export function isRuinEnemy(kind: EnemyKind): boolean {
  return kind === "ruin_golem" || kind === "ruin_guardian";
}

/**
 * 石兵・番人の動き（animateEnemy から呼ぶ。足元の位置と向きは置いてある）。重い石の体なので、
 * 歩くと左右に重く揺れ、構えると身を反らし、攻撃では前へ倒れこむ。番人は構えのあいだ少し震える
 */
export function animateRuinEnemy(mesh: AbstractMesh, kind: EnemyKind, act: EnemyAct, t: number): void {
  const big = kind === "ruin_guardian";
  switch (act) {
    case "move":
      mesh.rotation.z += Math.sin(t * 4) * 0.06;
      mesh.position.y += Math.abs(Math.sin(t * 4)) * 0.06;
      return;
    case "windup":
      mesh.rotation.x = big ? -0.08 : -0.3;
      if (big) mesh.position.x += Math.sin(t * 50) * 0.03;
      return;
    case "dash":
      mesh.rotation.x = big ? 0.05 : 0.35;
      return;
    case "recover":
      // すき：前かがみで止まる（番人は背中の核が見える）
      mesh.rotation.x = big ? 0.22 : 0.12;
      return;
    case "idle":
      mesh.scaling.y = 1 + Math.sin(t * 1.2) * 0.01;
      return;
  }
}
