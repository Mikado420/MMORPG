import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { STELES, STELE_IDS } from "@mmorpg/shared";
import type { Terrain } from "./terrain/terrain";

/** 転移の石碑の色 */
const COLORS = { stone: "#9AA0A8", base: "#6E737B", glow: "#7FD6FF" } as const;

/** 転移の石碑（王都・農村）をすべて置く。触れたか・移動できるかは server が決める */
export function createSteleMeshes(scene: Scene, terrain: Terrain): void {
  const root = createSteleMesh(scene);
  STELE_IDS.forEach((id, i) => {
    const s = STELES[id];
    const mesh = i === 0 ? root : root.clone(`stele-${id}`);
    mesh.position.set(s.x, terrain.standHeight(s.x, s.z), s.z);
  });
}

/**
 * 転移の石碑の見た目。台座の上に石の板が立ち、てっぺんに青く光る玉が浮かぶ。足元が y=0
 */
function createSteleMesh(scene: Scene): Mesh {
  const root = new Mesh("stele", scene);
  const mat = (key: keyof typeof COLORS): StandardMaterial => {
    const m = new StandardMaterial(`stele-${key}`, scene);
    m.diffuseColor = Color3.FromHexString(COLORS[key]);
    m.specularColor = Color3.Black();
    if (key === "glow") m.emissiveColor = Color3.FromHexString(COLORS.glow);
    return m;
  };
  const base = CreateCylinder("stele-base", { height: 0.4, diameter: 3, tessellation: 12 }, scene);
  base.position.y = 0.2;
  base.material = mat("base");
  const slab = CreateBox("stele-slab", { width: 1.2, height: 3.2, depth: 0.5 }, scene);
  slab.position.y = 2;
  slab.material = mat("stone");
  const orb = CreateSphere("stele-orb", { diameter: 0.6, segments: 8 }, scene);
  orb.position.y = 4.1;
  orb.material = mat("glow");
  for (const part of [base, slab, orb]) {
    part.parent = root;
    part.isPickable = false;
  }
  return root;
}
