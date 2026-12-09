import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { GORGE_ENEMY_LOOK as L } from "./gorge/gorgeConfig";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { bakeTemplate, paint } from "./modelKit";

// 霧の渓谷の敵の見た目（岩トカゲ・水晶スライム。空を飛ぶ3体は gorgeFlyerMeshes.ts）。どれも足元が y=0、前が +z。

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

/** 水晶スライム：すき通った水色の体に、背中から生える水晶のとげ、青い芯 */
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
