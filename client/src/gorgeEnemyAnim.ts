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
 * 霧の渓谷の敵の動き（animateEnemy から呼ぶ。足元の位置と向きは置いてある）。hide は岩に化けているか、tail は尾の薙ぎ払いの構えか。
 * - ミストフライ：せわしなく羽ばたき、不規則にひらひら飛ぶ。構え（旋回）で体のまわりをまわり、急に向きを変えて飛びかかる
 * - ミストフェアリー：ふわふわ浮かび、ときどき霧に溶けて小さく薄くなる。霧を吹くとき（構え・dash）は体をそらす
 * - ミストドラゴン：ふだんは高台の岩に止まってゆっくり翼を動かす。急降下の構えで高く上がり、尾の構えでは体をひねって薙ぎ払う
 * - 岩トカゲ：岩に化けているときは体を伏せて動かない。現すと跳びかかる
 * - 魔晶スライム：ぷるぷる揺れて跳ねる
 */
export function animateGorgeEnemy(mesh: AbstractMesh, kind: EnemyKind, act: EnemyAct, t: number, hide: boolean, tail = false): void {
  if (kind === "rock_lizard") return animateLizard(mesh, act, t, hide);
  if (kind === "crystal_slime") return animateCrystalSlime(mesh, act, t);
  if (kind === "harpy") return animateMistFairy(mesh, act, t);
  if (kind === "mist_lord") return animateDragon(mesh, act, t, tail);
  animateMistFly(mesh, act, t);
}

/** ミストフライ：不規則にひらひら飛ぶ。構えると体のまわりを旋回し、急降下で飛びかかる */
function animateMistFly(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  const hover = hoverOf("mist_eagle");
  mesh.position.y += hover + Math.sin(t * A.flapSpeed * 1.6) * A.flapHeight * 1.4 + Math.sin(t * A.flyFlutterSpeed) * A.flyFlutter;
  mesh.position.x += Math.sin(t * A.flyFlutterSpeed * 1.3) * A.flyFlutter;
  mesh.rotation.z += Math.sin(t * A.flapSpeed * 0.7) * 0.18;
  switch (act) {
    case "windup":
      // 霧の中で旋回する（円をえがいて、ときどき向きを変える）
      mesh.position.x += Math.cos(t * A.flyTurnSpeed) * A.flyTurnRadius;
      mesh.position.z += Math.sin(t * A.flyTurnSpeed) * A.flyTurnRadius;
      mesh.position.y += A.windupRise * 0.5;
      mesh.rotation.y += Math.sin(t * A.flyTurnSpeed * 2) * 0.6;
      mesh.rotation.z += Math.sin(t * A.flyTurnSpeed) * 0.4;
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

/** ミストフェアリー：ふわふわ浮かび、ときどき霧に溶けて小さく薄くなる（溶けているあいだは見えない） */
function animateMistFairy(mesh: AbstractMesh, act: EnemyAct, t: number): void {
  mesh.position.y += hoverOf("harpy") + Math.sin(t * A.flapSpeed * 0.8) * A.flapHeight;
  mesh.rotation.z += Math.sin(t * A.flapSpeed * 0.4) * 0.08;
  const fade = Math.sin(t * A.fairyFadeSpeed);
  if (act === "idle" || act === "move") {
    if (fade > A.fairyFadeLevel) {
      // 霧に溶ける：だんだん縮んで、いちばん薄いあいだは見えない。また近くに現れる
      const k = (fade - A.fairyFadeLevel) / (1 - A.fairyFadeLevel);
      mesh.scaling.setAll(1 - k * (1 - A.fairyFadeScale));
      if (k > 0.8) mesh.setEnabled(false);
    }
  }
  if (act === "windup" || act === "dash") {
    mesh.rotation.x = -0.35;
    mesh.position.y += 0.5;
    mesh.scaling.set(1.12 + Math.sin(t * 40) * 0.04, 1.08, 1.12);
  }
}

/** ミストドラゴン：ふだんは止まって、構えで高く舞い上がる。尾の構えは体をひねる */
function animateDragon(mesh: AbstractMesh, act: EnemyAct, t: number, tail: boolean): void {
  const hover = hoverOf("mist_lord");
  const perched = act === "idle";
  const flap = Math.sin(t * A.flapSpeed * (perched ? A.dragonPerchFlap : 0.6)) * A.flapHeight;
  mesh.position.y += (perched ? hover * A.dragonPerchHeight : hover) + flap;
  mesh.rotation.z += Math.sin(t * A.flapSpeed * 0.5) * 0.04;
  if (tail && (act === "windup" || act === "dash")) {
    // 尾の薙ぎ払い：構えで体を後ろへひねり、振り抜くときに一回りする
    mesh.position.y -= hover * 0.5;
    mesh.rotation.y += act === "windup" ? -A.dragonTailWind : A.dragonTailSwing;
    mesh.rotation.x = -0.1;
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
