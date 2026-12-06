import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { SCARECROW_RADIUS } from "@mmorpg/shared";

/** 訓練用のかかしの色 */
const COLORS = {
  pole: "#6B4A2B",
  straw: "#D9B65A",
  cloth: "#8A5A3C",
  head: "#E8D9A8",
} as const;

/**
 * 訓練用のかかしの見た目（柱・横木・わらの体・頭）。足元が y=0 になる。
 * 体の太さは当たり判定の半径（SCARECROW_RADIUS）に合わせる
 */
export function createScarecrowMesh(scene: Scene, name: string): Mesh {
  const root = new Mesh(name, scene);
  const mat = (key: keyof typeof COLORS): StandardMaterial => {
    const m = new StandardMaterial(`${name}-${key}`, scene);
    m.diffuseColor = Color3.FromHexString(COLORS[key]);
    m.specularColor = Color3.Black();
    return m;
  };

  const pole = CreateCylinder(`${name}-pole`, { height: 2.2, diameter: 0.14, tessellation: 8 }, scene);
  pole.position.y = 1.1;
  pole.material = mat("pole");

  const arm = CreateCylinder(`${name}-arm`, { height: 1.6, diameter: 0.1, tessellation: 6 }, scene);
  arm.rotation.z = Math.PI / 2;
  arm.position.y = 1.55;
  arm.material = pole.material;

  const body = CreateCylinder(
    `${name}-body`,
    { height: 0.9, diameterTop: SCARECROW_RADIUS * 1.6, diameterBottom: SCARECROW_RADIUS * 2, tessellation: 10 },
    scene,
  );
  body.position.y = 1.25;
  body.material = mat("straw");

  const cloth = CreateBox(`${name}-cloth`, { width: 0.9, height: 0.35, depth: 0.5 }, scene);
  cloth.position.y = 1.55;
  cloth.material = mat("cloth");

  const head = CreateSphere(`${name}-head`, { diameter: 0.5, segments: 8 }, scene);
  head.position.y = 2.0;
  head.material = mat("head");

  // 向きの目印（顔の前の小さな布）
  const face = CreateBox(`${name}-face`, { width: 0.2, height: 0.12, depth: 0.1 }, scene);
  face.position.set(0, 2.0, 0.25);
  face.material = cloth.material;

  for (const part of [pole, arm, body, cloth, head, face]) {
    part.parent = root;
    part.isPickable = false;
  }
  return root;
}
