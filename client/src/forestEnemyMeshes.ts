import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { FOREST_ENEMY_LOOK } from "./forest/forestConfig";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { bakeTemplate, paint } from "./modelKit";

// 古樹の森の敵の見た目（ウッドハウンド・マッシド・トレント）。どれも足元が y=0、前が +z

export function cyl(scene: Scene, color: string, dTop: number, dBottom: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0): Mesh {
  const m = paint(CreateCylinder(`fc-${color}-${h}`, { height: h, diameterTop: dTop, diameterBottom: dBottom, tessellation: 7 }, scene), color);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  return m;
}

/** ウッドハウンド：ハウンドより大きく、灰色の毛と首のたてがみ、光る緑の目 */
export function buildForestWolf(scene: Scene): Mesh {
  const c = FOREST_ENEMY_LOOK.wolf;
  const parts = [
    sphere(scene, c.body, 0.7, 0, 0.7, 0, 0.85, 0.8, 1.55),
    sphere(scene, c.belly, 0.56, 0, 0.58, 0.05, 0.8, 0.5, 1.35),
    sphere(scene, c.mane, 0.62, 0, 0.86, 0.38, 1.05, 1, 0.8),
    sphere(scene, c.body, 0.48, 0, 0.98, 0.6, 1, 0.95, 1.05),
    sphere(scene, c.belly, 0.28, 0, 0.9, 0.86, 0.8, 0.65, 1.4),
    sphere(scene, c.nose, 0.1, 0, 0.93, 1.03),
    cone(scene, c.mane, 0.28, 0.16, -0.13, 1.26, 0.56, 0, 0.2),
    cone(scene, c.mane, 0.28, 0.16, 0.13, 1.26, 0.56, 0, -0.2),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.08, s * 0.11, 1.04, 0.8)),
    cone(scene, c.mane, 0.6, 0.2, 0, 0.78, -0.6, -2.0),
    ...[-1, 1].flatMap((s) => [leg(scene, c.leg, 0.5, 0.12, s * 0.18, 0.34), leg(scene, c.leg, 0.5, 0.12, s * 0.18, -0.34)]),
  ];
  return bakeTemplate(scene, "forestWolfTemplate", parts);
}

/** マッシド：太い白い柄の体に、紫の大きな傘と黄色い斑点。短い腕と小さな目 */
export function buildPoisonShroom(scene: Scene): Mesh {
  const c = FOREST_ENEMY_LOOK.shroom;
  const parts = [
    cyl(scene, c.stem, 0.75, 0.95, 1.1, 0, 0.55, 0),
    sphere(scene, c.gill, 1.5, 0, 1.18, 0, 1, 0.18, 1),
    sphere(scene, c.cap, 1.7, 0, 1.3, 0, 1, 0.55, 1),
    ...[
      [0.4, 1.62, 0.3],
      [-0.45, 1.55, 0.2],
      [0.1, 1.72, -0.35],
      [-0.2, 1.45, -0.6],
      [0.62, 1.4, -0.3],
    ].map(([x, y, z]) => sphere(scene, c.spot, 0.24, x!, y!, z!, 1, 0.5, 1)),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, c.eye, 0.1, s * 0.15, 0.85, 0.42),
      cyl(scene, c.arm, 0.12, 0.16, 0.55, s * 0.5, 0.62, 0.05, 0, s * 0.9),
      leg(scene, c.arm, 0.2, 0.28, s * 0.2, 0),
    ]),
  ];
  return bakeTemplate(scene, "poisonShroomTemplate", parts, FOREST_ENEMY_LOOK.glow * 0.4);
}

/** トレント：太い幹の体に葉の茂った頭、枝の腕、根の足。光る目 */
export function buildTreant(scene: Scene): Mesh {
  const c = FOREST_ENEMY_LOOK.treant;
  const parts = [
    cyl(scene, c.bark, 1.5, 2.2, 3, 0, 1.6, 0),
    cyl(scene, c.barkDark, 0.5, 0.9, 0.9, 0.6, 1.2, 0.75, 0.3, 0),
    sphere(scene, c.moss, 1.2, -0.5, 2.6, 0.6, 1, 0.5, 0.6),
    sphere(scene, c.leaf[0], 3.2, 0, 3.9, -0.1, 1, 0.75, 1),
    sphere(scene, c.leaf[1], 2.2, 0.9, 4.5, 0.2, 1, 0.8, 1),
    sphere(scene, c.leaf[2], 2.1, -0.9, 4.4, -0.4, 1, 0.8, 1),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, c.eye, 0.24, s * 0.35, 2.55, 0.92),
      // 枝の腕（前へ振り下ろす）
      cyl(scene, c.bark, 0.25, 0.5, 2.2, s * 1.35, 2.1, 0.35, 0.5, s * 0.6),
      sphere(scene, c.leaf[0], 0.9, s * 1.95, 1.3, 0.9),
      // 根の足
      cyl(scene, c.barkDark, 0.35, 0.7, 1.1, s * 0.7, 0.35, 0.2, 0.4, s * 0.5),
      cyl(scene, c.barkDark, 0.3, 0.6, 1, s * 0.5, 0.3, -0.6, -0.5, s * 0.3),
    ]),
  ];
  return bakeTemplate(scene, "treantTemplate", parts);
}
