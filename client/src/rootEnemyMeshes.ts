import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { cyl } from "./forestEnemyMeshes";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { bakeTemplate } from "./modelKit";
import { ROOT_ENEMY_LOOK } from "./root/rootConfig";

// 古樹の根の迷宮の敵の見た目（マッシドキング・分身）。どれも足元が y=0、前が +z

type KingColors = (typeof ROOT_ENEMY_LOOK)["king"] | (typeof ROOT_ENEMY_LOOK)["clone"];

/**
 * 王の形：太い柄の体に、大きく垂れた傘と斑点、まわりの小さな茸、頭の金の冠、太い腕。
 * k は大きさの倍率（マッシドの何倍か）
 */
function kingParts(scene: Scene, c: KingColors, k: number): Mesh[] {
  const spots: Array<[number, number, number]> = [
    [0.45, 1.62, 0.35],
    [-0.5, 1.55, 0.25],
    [0.1, 1.74, -0.4],
    [-0.25, 1.48, -0.65],
    [0.7, 1.42, -0.3],
    [-0.75, 1.4, -0.2],
    [0.3, 1.5, 0.7],
  ];
  return [
    cyl(scene, c.stem, 0.8 * k, 1.05 * k, 1.15 * k, 0, 0.58 * k, 0),
    sphere(scene, c.gill, 1.7 * k, 0, 1.2 * k, 0, 1, 0.18, 1),
    sphere(scene, c.cap, 1.95 * k, 0, 1.34 * k, 0, 1, 0.58, 1),
    ...spots.map(([x, y, z]) => sphere(scene, c.spot, 0.26 * k, x * k, y * k, z * k, 1, 0.5, 1)),
    // 冠（傘のてっぺんに、5本の尖り）
    cyl(scene, c.crown, 0.55 * k, 0.62 * k, 0.16 * k, 0, 1.86 * k, 0),
    ...[0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      return cone(scene, c.crown, 0.28 * k, 0.14 * k, Math.sin(a) * 0.24 * k, 2.06 * k, Math.cos(a) * 0.24 * k);
    }),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, c.eye, 0.13 * k, s * 0.18 * k, 0.88 * k, 0.45 * k),
      cyl(scene, c.arm, 0.16 * k, 0.24 * k, 0.75 * k, s * 0.6 * k, 0.62 * k, 0.1 * k, 0, s * 0.9),
      sphere(scene, c.cap, 0.3 * k, s * 0.95 * k, 0.36 * k, 0.15 * k, 1, 0.6, 1),
      leg(scene, c.arm, 0.24 * k, 0.34 * k, s * 0.24 * k, 0),
      // 足元に生えた小さな茸
      cyl(scene, c.stem, 0.08 * k, 0.1 * k, 0.25 * k, s * 0.7 * k, 0.12 * k, -0.45 * k),
      sphere(scene, c.cap, 0.3 * k, s * 0.7 * k, 0.26 * k, -0.45 * k, 1, 0.5, 1),
    ]),
  ];
}

/** マッシドキング：マッシドより大きく、紫の傘に金の冠をいただく */
export function buildMushroomKing(scene: Scene): Mesh {
  return bakeTemplate(scene, "mushroomKingTemplate", kingParts(scene, ROOT_ENEMY_LOOK.king, 2.1), ROOT_ENEMY_LOOK.kingGlow);
}

/** マッシドキングの分身：王と同じ形で少し小さく、色が淡い（傘が強く光る） */
export function buildKingClone(scene: Scene): Mesh {
  return bakeTemplate(scene, "kingCloneTemplate", kingParts(scene, ROOT_ENEMY_LOOK.clone, 1.55), ROOT_ENEMY_LOOK.cloneGlow);
}
