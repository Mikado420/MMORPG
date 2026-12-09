import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { ENEMY_DEFS, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import { GORGE_ENEMY_ANIM as A } from "./gorge/gorgeConfig";

const GORGE_KINDS: readonly EnemyKind[] = ["mist_eagle", "rock_lizard", "harpy", "crystal_slime", "mist_lord"];

/** 霧の渓谷の敵か（独自の動きをする） */
export function isGorgeEnemy(kind: EnemyKind): boolean {
  return GORGE_KINDS.includes(kind);
}

/** 空を飛ぶ敵が浮かぶ高さ（m）。飛ばない敵は 0 */
export function hoverOf(kind: EnemyKind): number {
  return ENEMY_DEFS[kind].flies?.hover ?? 0;
}

/**
 * 霧の渓谷の敵の動き（animateEnemy から呼ぶ。足元の位置と向きは置いてある）。hide は岩に化けているか。
 * - ミストフライ・ミストドラゴン：羽ばたきながら浮かび、構えで高く上がり、急降下で一気に下がる
 * - ミストフェアリー：羽ばたいて浮かび、霧を吹くとき（構え・dash）は体をそらす
 * - 岩トカゲ：岩に化けているときは体を伏せて動かない。現すと跳びかかる
 * - 魔晶スライム：ぷるぷる揺れて跳ねる
 */
export function animateGorgeEnemy(mesh: AbstractMesh, kind: EnemyKind, act: EnemyAct, t: number, hide: boolean): void {
  const hover = hoverOf(kind);
  if (kind === "rock_lizard") return animateLizard(mesh, act, t, hide);
  if (kind === "crystal_slime") return animateCrystalSlime(mesh, act, t);
  const flap = Math.sin(t * A.flapSpeed * (kind === "mist_lord" ? 0.6 : 1)) * A.flapHeight;
  mesh.position.y += hover + flap;
  mesh.rotation.z += Math.sin(t * A.flapSpeed * 0.5) * 0.06;
  if (kind === "harpy") {
    if (act === "windup" || act === "dash") {
      mesh.rotation.x = -0.35;
      mesh.position.y += 0.5;
      mesh.scaling.set(1.12 + Math.sin(t * 40) * 0.04, 1.08, 1.12);
    }
    return;
  }
  switch (act) {
    case "windup":
      mesh.position.y += A.windupRise;
      mesh.rotation.x = -0.35;
      mesh.position.x += Math.sin(t * 40) * 0.03;
      return;
    case "dash":
      mesh.position.y -= A.diveDrop - hover * 0.4;
      mesh.rotation.x = 0.55;
      return;
    case "recover":
      mesh.position.y += 0.4;
      mesh.rotation.x = -0.1;
      return;
    default:
      return;
  }
}

function animateLizard(mesh: AbstractMesh, act: EnemyAct, t: number, hide: boolean): void {
  if (hide) {
    // 岩に化けている：低く伏せて、動かない
    mesh.scaling.set(1.05, A.rockSquash, 1.05);
    return;
  }
  switch (act) {
    case "move":
      mesh.position.y += Math.abs(Math.sin(t * 9)) * 0.06;
      mesh.rotation.z += Math.sin(t * 9) * 0.05;
      return;
    case "windup":
      mesh.rotation.x = -0.25;
      mesh.scaling.y = 1.15;
      return;
    case "dash":
      mesh.rotation.x = 0.3;
      mesh.position.y += 0.15;
      return;
    case "recover":
      mesh.scaling.y = 0.9;
      return;
    default:
      mesh.scaling.y = 1 + Math.sin(t * 2.5) * 0.02;
  }
}

function animateCrystalSlime(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  const wobble = Math.sin(t * 4) * 0.04;
  switch (act) {
    case "move":
      mesh.position.y += Math.abs(Math.sin(t * 6)) * 0.18;
      mesh.scaling.set(1 - wobble, 1 + wobble * 2, 1 - wobble);
      return;
    case "windup":
      mesh.scaling.set(1.15, 0.8 + Math.sin(t * 30) * 0.03, 1.15);
      return;
    case "dash":
      mesh.scaling.set(0.9, 1.1, 1.2);
      mesh.rotation.x = 0.25;
      return;
    case "recover":
      mesh.scaling.set(1.1, 0.88, 1.1);
      return;
    default:
      mesh.scaling.set(1 + wobble, 1 - wobble, 1 + wobble);
  }
}
