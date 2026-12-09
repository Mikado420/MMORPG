import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { cyl } from "./forestEnemyMeshes";
import { sphere } from "./hillEnemyMeshes";
import { bakeTemplate } from "./modelKit";
import { GUARDIAN_ENEMY_LOOK as L } from "./guardian/guardianConfig";

// 大ボス「大樹の守護神」と森の精霊の見た目。足元が y=0、前が +z

/** 古樹の枝のような角を1本ぶん（s は左右。-1 か 1） */
function antler(scene: Scene, s: number): Mesh[] {
  const parts: Mesh[] = [];
  // 頭から外へ、上へと伸び、途中で枝分かれする
  const base = { x: s * 0.45, y: 4.9, z: 2.3 };
  parts.push(cyl(scene, L.antler, 0.16, 0.26, 1.6, base.x + s * 0.35, base.y + 0.7, base.z - 0.1, -0.2, -s * 0.5));
  parts.push(cyl(scene, L.antler, 0.12, 0.18, 1.6, base.x + s * 0.95, base.y + 1.8, base.z - 0.3, -0.3, -s * 0.25));
  parts.push(cyl(scene, L.antler, 0.08, 0.13, 1.2, base.x + s * 1.6, base.y + 1.7, base.z + 0.1, 0.4, -s * 1.1));
  parts.push(cyl(scene, L.antler, 0.08, 0.12, 1.3, base.x + s * 1.05, base.y + 2.8, base.z - 0.6, -0.6, -s * 0.1));
  parts.push(cyl(scene, L.antler, 0.07, 0.11, 1.0, base.x + s * 0.5, base.y + 2.3, base.z + 0.2, 0.5, s * 0.5));
  // 枝の先に光る苔と小さな花
  for (const [dx, dy, dz] of [
    [1.95, 2.2, 0.3],
    [1.1, 3.4, -0.9],
    [0.3, 2.75, 0.5],
    [1.25, 2.5, -0.4],
  ] as const) {
    parts.push(sphere(scene, L.antlerTip, 0.26, base.x + s * dx, base.y + dy, base.z + dz));
  }
  parts.push(sphere(scene, L.flower[0], 0.3, base.x + s * 0.9, base.y + 1.4, base.z - 0.1));
  return parts;
}

/** 大樹の守護神：光る苔と花をまとった巨大な鹿。長い脚、苔の背、古樹の枝のような角、白く光る目 */
export function buildForestGuardian(scene: Scene): Mesh {
  const parts: Mesh[] = [
    // 胴と腹、背中の苔
    sphere(scene, L.body, 2.6, 0, 2.9, -0.2, 1.05, 0.95, 1.85),
    sphere(scene, L.belly, 2.1, 0, 2.6, -0.1, 0.95, 0.7, 1.6),
    sphere(scene, L.moss, 2.4, 0, 3.55, -0.3, 0.95, 0.42, 1.7),
    sphere(scene, L.mossLight, 1.1, -0.5, 3.85, -1.0, 1, 0.45, 1.2),
    sphere(scene, L.mossLight, 0.9, 0.55, 3.8, 0.5, 1, 0.45, 1.1),
    // 首と頭、鼻先
    cyl(scene, L.body, 0.9, 1.3, 2.0, 0, 4.0, 1.9, 0.75, 0),
    sphere(scene, L.moss, 1.3, 0, 4.2, 1.7, 1, 0.8, 1.1),
    sphere(scene, L.body, 1.1, 0, 4.85, 2.55, 0.9, 0.9, 1.25),
    sphere(scene, L.belly, 0.7, 0, 4.6, 3.2, 0.9, 0.75, 1),
    // しっぽ
    sphere(scene, L.mossLight, 0.6, 0, 3.2, -2.6),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, L.eye, 0.2, s * 0.38, 5.0, 2.95),
      // 耳
      sphere(scene, L.body, 0.32, s * 0.6, 5.2, 2.35, 1.6, 0.6, 0.7),
      // 前脚と後ろ脚（細く長い。蹄は暗い色）
      cyl(scene, L.body, 0.38, 0.55, 2.4, s * 0.65, 1.2, 1.3),
      sphere(scene, L.hoof, 0.48, s * 0.65, 0.12, 1.32, 1, 0.5, 1.1),
      cyl(scene, L.body, 0.4, 0.6, 2.4, s * 0.65, 1.2, -1.6),
      sphere(scene, L.hoof, 0.5, s * 0.65, 0.12, -1.58, 1, 0.5, 1.1),
      // 体に咲く花
      sphere(scene, L.flower[1], 0.34, s * 0.9, 3.4, -0.9),
      sphere(scene, L.flower[2], 0.3, s * 0.95, 3.2, 0.6),
      sphere(scene, L.flower[0], 0.28, s * 0.5, 4.5, 1.6),
      ...antler(scene, s),
    ]),
  ];
  return bakeTemplate(scene, "forestGuardianTemplate", parts, 0.08);
}

/** 森の精霊：葉をまとった、ふわりと光る小さな玉 */
export function buildForestSpirit(scene: Scene): Mesh {
  const parts = [
    sphere(scene, L.spirit, 0.8, 0, 0.6, 0),
    sphere(scene, L.eye, 0.14, -0.14, 0.72, 0.34),
    sphere(scene, L.eye, 0.14, 0.14, 0.72, 0.34),
    sphere(scene, L.spiritLeaf, 0.5, 0, 1.05, -0.05, 0.5, 0.3, 1.2),
    sphere(scene, L.spiritLeaf, 0.42, -0.42, 0.75, -0.1, 1.2, 0.3, 0.5),
    sphere(scene, L.spiritLeaf, 0.42, 0.42, 0.75, -0.1, 1.2, 0.3, 0.5),
  ];
  return bakeTemplate(scene, "forestSpiritTemplate", parts, 0.55);
}
