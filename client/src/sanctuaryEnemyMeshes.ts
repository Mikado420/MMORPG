import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { cyl } from "./forestEnemyMeshes";
import { sphere } from "./hillEnemyMeshes";
import { bakeTemplate } from "./modelKit";
import { MOSS_GUARDIAN_LOOK as L } from "./sanctuary/sanctuaryConfig";

// 守護獣の聖域の敵の見た目（苔の番人）。足元が y=0、前が +z

/** 苔の番人：苔むした石を積んだ巨体。太い腕と小さな頭、背中と肩に生えた光る苔、緑に光る目 */
export function buildMossGuardian(scene: Scene): Mesh {
  const parts = [
    cyl(scene, L.stone, 2.4, 3.0, 2.6, 0, 1.9, 0),
    sphere(scene, L.stoneDark, 2.2, 0, 3.4, 0.1, 1.2, 0.9, 1),
    sphere(scene, L.stone, 1.6, 0, 4.1, 0.55, 1, 0.9, 1),
    sphere(scene, L.moss, 2.8, 0, 3.9, -0.6, 1.1, 0.4, 1),
    sphere(scene, L.mossLight, 1.4, -0.9, 4.0, -0.9, 1, 0.45, 1),
    sphere(scene, L.mossLight, 1.1, 1.0, 3.8, -0.3, 1, 0.45, 1),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, L.eye, 0.28, s * 0.35, 4.2, 1.28),
      // 太い石の腕（前へ振り下ろす）と、苔をかぶった拳
      cyl(scene, L.stone, 1.0, 1.5, 3, s * 1.9, 2.5, 0.45, 0.5, s * 0.25),
      sphere(scene, L.stoneDark, 1.8, s * 2.15, 1.0, 1.1),
      sphere(scene, L.moss, 1.1, s * 2.15, 1.65, 1.0, 1, 0.5, 1),
      // 太い石の足
      cyl(scene, L.stoneDark, 1.2, 1.5, 1.2, s * 0.95, 0.6, 0.1),
    ]),
  ];
  return bakeTemplate(scene, "mossGuardianTemplate", parts, L.glow);
}
