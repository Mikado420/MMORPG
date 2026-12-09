import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { GORGE_ENEMY_LOOK as L } from "./gorge/gorgeConfig";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { bakeTemplate, paint } from "./modelKit";

// 霧の渓谷の敵の見た目（ミストフライ・岩トカゲ・ミストフェアリー・魔晶スライム・ミストドラゴン）。どれも足元が y=0、前が +z。
// 飛ぶ敵（ミストフライ・ミストフェアリー・ミストドラゴン）の浮かぶ高さは、見た目の動き（gorgeEnemyAnim.ts）で足す

/** 翼：横に広い平らな板（side は左右、span は広がり、spread は前後の幅） */
function wing(scene: Scene, color: string, side: number, span: number, spread: number, y: number, z: number): Mesh {
  const m = paint(CreateBox(`gw-${color}`, { width: span, height: 0.07, depth: spread }, scene), color);
  m.position.set(side * span * 0.5, y, z);
  m.rotation.z = side * 0.12;
  return m;
}

/** ミストフライの形（ミストドラゴンは同じ形を大きく作り、冠羽を付ける）。k は大きさの倍率 */
function eagle(scene: Scene, c: typeof L.eagle | typeof L.lord, k: number, crest: boolean): Mesh[] {
  const parts: Mesh[] = [
    sphere(scene, c.body, 0.7 * k, 0, 0.9 * k, 0, 0.8, 0.75, 1.5),
    sphere(scene, "belly" in c ? c.belly : "#F2F4F6", 0.5 * k, 0, 0.78 * k, 0.05 * k, 0.8, 0.6, 1.3),
    sphere(scene, c.body, 0.42 * k, 0, 1.05 * k, 0.6 * k, 1, 1, 1.05),
    cone(scene, c.beak, 0.3 * k, 0.16 * k, 0, 1.0 * k, 0.9 * k, Math.PI / 2 + 0.25, 0),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.08 * k, s * 0.14 * k, 1.12 * k, 0.78 * k)),
    wing(scene, c.wing, -1, 1.6 * k, 0.8 * k, 1.0 * k, 0),
    wing(scene, c.wing, 1, 1.6 * k, 0.8 * k, 1.0 * k, 0),
    cone(scene, c.wing, 0.7 * k, 0.5 * k, 0, 0.85 * k, -0.7 * k, -Math.PI / 2 - 0.3, 0),
    ...[-1, 1].map((s) => leg(scene, c.talon, 0.4 * k, 0.07 * k, s * 0.14 * k, 0.1 * k)),
  ];
  if (crest) {
    for (const s of [-1, 0, 1]) parts.push(cone(scene, "crest" in c ? c.crest : c.wing, 0.5 * k, 0.12 * k, s * 0.1 * k, 1.45 * k, 0.45 * k, -0.4, s * 0.25));
  }
  return parts;
}

/** ミストフライ：灰褐色の羽に白い腹、黄色いくちばしと目。大きく翼を広げる */
export function buildMistEagle(scene: Scene): Mesh {
  return bakeTemplate(scene, "mistEagleTemplate", eagle(scene, L.eagle, 1.15, false));
}

/** ミストドラゴン：白い羽に金の冠羽、青く光る目のミストフライ（大きい） */
export function buildMistLord(scene: Scene): Mesh {
  return bakeTemplate(scene, "mistLordTemplate", eagle(scene, L.lord, 2.2, true), L.glow * 0.5);
}

/** 岩トカゲ：苔むした岩の背中の板、低い体、長い尾。岩に化けているときは、体を伏せて岩に見せる */
export function buildRockLizard(scene: Scene): Mesh {
  const parts = [
    sphere(scene, L.lizard.skin, 1.0, 0, 0.5, 0, 0.95, 0.55, 1.6),
    sphere(scene, L.lizard.rock, 0.9, 0, 0.72, -0.05, 1, 0.6, 1.2),
    sphere(scene, L.lizard.rock, 0.65, 0.3, 0.7, 0.35, 1, 0.7, 1),
    sphere(scene, L.lizard.moss, 0.5, -0.2, 0.92, -0.1, 1.3, 0.35, 1.2),
    sphere(scene, L.lizard.belly, 0.5, 0, 0.4, 0.95, 1, 0.8, 1.2),
    cone(scene, L.lizard.skin, 1.1, 0.4, 0, 0.35, -1.1, -Math.PI / 2 - 0.15, 0),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, L.lizard.eye, 0.1, s * 0.2, 0.62, 1.2),
      leg(scene, L.lizard.skin, 0.35, 0.18, s * 0.5, 0.45),
      leg(scene, L.lizard.skin, 0.35, 0.18, s * 0.5, -0.45),
    ]),
    ...[-0.3, 0.1, 0.5].map((z) => cone(scene, L.lizard.spike, 0.3, 0.14, 0, 0.98, z)),
  ];
  return bakeTemplate(scene, "rockLizardTemplate", parts);
}

/** ミストフェアリー：人に似た体に、大きな紫の翼と、かぎ爪の足 */
export function buildHarpy(scene: Scene): Mesh {
  const c = L.harpy;
  const parts = [
    sphere(scene, c.feather, 0.6, 0, 0.95, 0, 0.8, 1.1, 0.8),
    sphere(scene, c.skin, 0.38, 0, 1.45, 0.05),
    sphere(scene, c.hair, 0.42, 0, 1.52, -0.08, 1, 0.9, 1),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, c.eye, 0.07, s * 0.1, 1.48, 0.2),
      wing(scene, c.feather, s, 1.5, 0.7, 1.2, -0.1),
      wing(scene, c.featherLight, s, 0.8, 0.55, 1.15, -0.5),
      leg(scene, c.talon, 0.45, 0.07, s * 0.15, 0.1),
    ]),
    cone(scene, c.feather, 0.7, 0.4, 0, 0.55, -0.35, -Math.PI / 2 - 0.5, 0),
  ];
  return bakeTemplate(scene, "harpyTemplate", parts);
}

/** 魔晶スライム：すき通った水色の体に、背中から生える魔晶のとげ、青い芯 */
export function buildCrystalSlime(scene: Scene): Mesh {
  const c = L.crystal;
  const parts = [
    sphere(scene, c.body, 1.6, 0, 0.62, 0, 1, 0.75, 1),
    sphere(scene, c.core, 0.55, 0, 0.65, 0, 1, 1, 1),
    cone(scene, c.crystal, 0.9, 0.3, 0.2, 1.25, -0.1, 0.1, -0.25),
    cone(scene, c.crystal, 0.7, 0.26, -0.3, 1.1, 0.15, -0.2, 0.3),
    cone(scene, c.crystal, 0.55, 0.22, 0.05, 1.05, -0.4, 0.4, 0),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.14, s * 0.26, 0.78, 0.66)),
  ];
  return bakeTemplate(scene, "crystalSlimeTemplate", parts, L.glow * 0.5);
}
