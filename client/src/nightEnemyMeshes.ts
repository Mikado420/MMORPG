import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { bakeTemplate, paint } from "./modelKit";
import { ENEMY_LOOK } from "./sceneConfig";

// 夜の敵の見た目（難破船の亡霊・動くカカシ・いたずら妖精・骸骨兵）。どれも足元が y=0、前が +z。外部の素材は使わない

function box(scene: Scene, color: string, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0): Mesh {
  const m = paint(CreateBox("nb", { width: w, height: h, depth: d }, scene), color);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  return m;
}

/** 難破船の亡霊：ぼろぼろの裾の白い体、くぼんだ目、前に伸ばした腕。ぼんやり光る */
export function buildShipwreckGhost(scene: Scene): Mesh {
  const c = ENEMY_LOOK.ghost;
  const parts = [
    cone(scene, c.body, 1.4, 1.2, 0, 0.75, 0),
    sphere(scene, c.body, 0.6, 0, 1.55, 0.02),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.14, s * 0.12, 1.58, 0.24, 1, 1.5, 0.6)),
    sphere(scene, c.eye, 0.12, 0, 1.36, 0.25, 1.2, 1.6, 0.6),
    ...[-1, 1].map((s) => cone(scene, c.body, 0.7, 0.18, s * 0.42, 1.1, 0.35, 1.2, s * 0.3)),
    ...[-0.4, 0, 0.4].map((x) => cone(scene, c.rag, 0.4, 0.2, x, 0.12, 0.3, 0, 3.1)),
  ];
  return bakeTemplate(scene, "ghostTemplate", parts, 0.35);
}

/** 動くカカシ：柱と横木にぼろ布とわらの体、かぼちゃの頭に三角帽子。目は光る */
export function buildWalkingScarecrow(scene: Scene): Mesh {
  const c = ENEMY_LOOK.walkingScarecrow;
  const pole = paint(CreateCylinder("nsPole", { height: 2.2, diameter: 0.14, tessellation: 5 }, scene), c.pole);
  pole.position.y = 1.1;
  const parts = [
    pole,
    box(scene, c.pole, 1.6, 0.12, 0.12, 0, 1.55, 0),
    sphere(scene, c.straw, 0.7, 0, 1.1, 0, 1, 1.2, 0.8),
    box(scene, c.cloth, 0.6, 0.6, 0.4, 0, 1.2, 0),
    ...[-1, 1].map((s) => cone(scene, c.straw, 0.4, 0.2, s * 0.85, 1.5, 0, 0, s * 1.57)),
    sphere(scene, c.head, 0.55, 0, 1.95, 0.02),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.1, s * 0.12, 1.98, 0.24, 1, 1, 0.5)),
    cone(scene, c.hat, 0.6, 0.7, 0, 2.4, 0),
    box(scene, c.hat, 0.9, 0.06, 0.9, 0, 2.12, 0),
  ];
  return bakeTemplate(scene, "walkingScarecrowTemplate", parts, 0.1);
}

/** いたずら妖精：小さな体に透ける羽、とんがり帽子。光る */
export function buildMischiefFairy(scene: Scene): Mesh {
  const c = ENEMY_LOOK.fairy;
  const parts = [
    sphere(scene, c.body, 0.34, 0, 0.35, 0, 0.9, 1.1, 0.9),
    sphere(scene, c.skin, 0.26, 0, 0.66, 0.02),
    cone(scene, c.hat, 0.3, 0.26, 0, 0.9, 0, -0.2),
    ...[-1, 1].map((s) => sphere(scene, c.wing, 0.34, s * 0.26, 0.5, -0.1, 0.25, 1, 0.7)),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.05, s * 0.07, 0.68, 0.12)),
    ...[-1, 1].map((s) => leg(scene, c.skin, 0.2, 0.06, s * 0.06, 0)),
  ];
  return bakeTemplate(scene, "fairyTemplate", parts, 0.5);
}

/** 骸骨兵：骨だけの体に、さびた剣と欠けた盾。目が青白く光る */
export function buildSkeletonSoldier(scene: Scene): Mesh {
  const c = ENEMY_LOOK.skeleton;
  const parts = [
    sphere(scene, c.bone, 0.46, 0, 1.55, 0.02, 1, 1.05, 1),
    box(scene, c.bone, 0.28, 0.14, 0.24, 0, 1.28, 0.03),
    ...[0, 1, 2].map((i) => box(scene, c.bone, 0.5 - i * 0.04, 0.06, 0.26, 0, 1.15 - i * 0.14, 0)),
    box(scene, c.bone, 0.06, 0.55, 0.06, 0, 0.98, -0.02),
    ...[-1, 1].map((s) => leg(scene, c.bone, 0.75, 0.09, s * 0.14, 0)),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.09, s * 0.1, 1.58, 0.2)),
    box(scene, c.bone, 0.2, 0.08, 0.12, 0, 1.4, 0.16),
    box(scene, c.rust, 0.08, 0.9, 0.04, 0.4, 1.15, 0.28, 0.5, 0),
    box(scene, c.rust, 0.28, 0.06, 0.06, 0.4, 0.8, 0.12, 0.5, 0),
    box(scene, c.shield, 0.08, 0.5, 0.4, -0.4, 1.0, 0.1),
  ];
  return bakeTemplate(scene, "skeletonTemplate", parts, 0.05);
}
