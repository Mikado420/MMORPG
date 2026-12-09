import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { bakeTemplate, paint } from "./modelKit";
import { ENEMY_LOOK } from "./sceneConfig";

// 風車の丘の敵の見た目（ハウンド・ワイルドボア・ゴブリン・キングボア）。どれも足元が y=0、前が +z

export function sphere(scene: Scene, color: string, d: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): Mesh {
  const m = paint(CreateSphere(`hs-${color}-${d}`, { diameter: d, segments: 6 }, scene), color);
  m.position.set(x, y, z);
  m.scaling.set(sx, sy, sz);
  return m;
}

export function cone(scene: Scene, color: string, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0): Mesh {
  const m = paint(CreateCylinder(`hc-${color}-${h}`, { height: h, diameterTop: 0, diameterBottom: d, tessellation: 5 }, scene), color);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  return m;
}

export function leg(scene: Scene, color: string, h: number, d: number, x: number, z: number): Mesh {
  const m = paint(CreateCylinder(`hl-${color}`, { height: h, diameter: d, tessellation: 5 }, scene), color);
  m.position.set(x, h / 2, z);
  return m;
}

/** ハウンド：細長い体、とがった耳と鼻先、黄色い目、垂れた尾 */
export function buildWildDog(scene: Scene): Mesh {
  const c = ENEMY_LOOK.wild_dog;
  const parts = [
    sphere(scene, c.body, 0.62, 0, 0.62, 0, 0.8, 0.75, 1.5),
    sphere(scene, c.belly, 0.5, 0, 0.52, 0.05, 0.75, 0.5, 1.3),
    sphere(scene, c.body, 0.44, 0, 0.86, 0.5, 1, 0.95, 1.05),
    sphere(scene, c.belly, 0.24, 0, 0.8, 0.74, 0.8, 0.7, 1.3),
    sphere(scene, c.nose, 0.09, 0, 0.83, 0.88),
    cone(scene, c.ear, 0.24, 0.14, -0.12, 1.12, 0.46, 0, 0.2),
    cone(scene, c.ear, 0.24, 0.14, 0.12, 1.12, 0.46, 0, -0.2),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.07, s * 0.1, 0.92, 0.68)),
    cone(scene, c.body, 0.5, 0.14, 0, 0.66, -0.55, -2.2),
    ...[-1, 1].flatMap((s) => [leg(scene, c.ear, 0.45, 0.11, s * 0.16, 0.32), leg(scene, c.ear, 0.45, 0.11, s * 0.16, -0.3)]),
  ];
  return bakeTemplate(scene, "wildDogTemplate", parts);
}

/** 猪の形（ワイルドボアとキングボアで色と大きさを変える）。ずんぐりした体、背中のたてがみ、鼻と牙 */
function buildBoarShape(scene: Scene, c: { body: string; mane: string; snout: string; tusk: string; eye: string }, name: string, extra: Mesh[] = []): Mesh {
  const parts = [
    sphere(scene, c.body, 1.2, 0, 0.85, 0, 1.25, 1, 1.55),
    sphere(scene, c.body, 0.8, 0, 0.9, 0.85, 1.05, 0.95, 1),
    sphere(scene, c.mane, 0.5, 0, 1.45, 0.1, 0.7, 0.55, 2.4),
    paint(CreateCylinder(`${name}-snout`, { height: 0.25, diameter: 0.38, tessellation: 8 }, scene), c.snout),
    ...[-1, 1].map((s) => cone(scene, c.tusk, 0.38, 0.12, s * 0.2, 0.86, 1.32, -0.6, s * 0.35)),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.1, s * 0.22, 1.08, 1.17)),
    ...[-1, 1].map((s) => cone(scene, c.mane, 0.22, 0.2, s * 0.3, 1.3, 0.75, -0.3, s * 0.4)),
    ...[-1, 1].flatMap((s) => [leg(scene, c.body, 0.42, 0.2, s * 0.38, 0.5), leg(scene, c.body, 0.42, 0.2, s * 0.38, -0.5)]),
    ...extra,
  ];
  const snout = parts[3]!;
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.85, 1.28);
  return bakeTemplate(scene, name, parts);
}

export function buildBoar(scene: Scene): Mesh {
  return buildBoarShape(scene, ENEMY_LOOK.boar, "boarTemplate");
}

/** キングボア：ワイルドボアより大きく黒い。白いたてがみと金の冠（キングボアだとすぐ分かるように） */
export function buildBoarKing(scene: Scene): Mesh {
  const c = ENEMY_LOOK.boarKing;
  const crown = paint(CreateCylinder("kingCrown", { height: 0.3, diameterTop: 0.55, diameterBottom: 0.45, tessellation: 6 }, scene), c.crown);
  crown.position.set(0, 1.55, 0.75);
  const spikes = [-1, 0, 1].map((s) => cone(scene, c.crown, 0.25, 0.12, s * 0.17, 1.8, 0.75));
  const mesh = buildBoarShape(scene, c, "boarKingTemplate", [crown, ...spikes]);
  // 体の大きさを当たり判定（ワイルドボアの約2倍）に合わせる
  mesh.scaling.set(1.9, 1.9, 1.9);
  mesh.bakeCurrentTransformIntoVertices();
  return mesh;
}

/** ゴブリン：緑の小鬼。大きな頭ととがった耳、腰布と棍棒 */
export function buildGoblin(scene: Scene): Mesh {
  const c = ENEMY_LOOK.goblin;
  const club = paint(CreateCylinder("gobClub", { height: 0.8, diameterTop: 0.2, diameterBottom: 0.08, tessellation: 6 }, scene), c.club);
  club.position.set(0.36, 0.85, 0.2);
  club.rotation.x = 0.9;
  const cloth = paint(CreateBox("gobCloth", { width: 0.5, height: 0.25, depth: 0.36 }, scene), c.cloth);
  cloth.position.y = 0.55;
  const parts = [
    sphere(scene, c.skin, 0.5, 0, 0.82, 0, 1, 1.1, 0.85),
    sphere(scene, c.skin, 0.52, 0, 1.32, 0.04),
    cone(scene, c.ear, 0.32, 0.14, -0.3, 1.38, 0, 0, 1.3),
    cone(scene, c.ear, 0.32, 0.14, 0.3, 1.38, 0, 0, -1.3),
    ...[-1, 1].map((s) => sphere(scene, c.eye, 0.09, s * 0.11, 1.38, 0.24)),
    sphere(scene, c.ear, 0.12, 0, 1.28, 0.28),
    cloth,
    club,
    ...[-1, 1].map((s) => leg(scene, c.skin, 0.5, 0.13, s * 0.12, 0)),
    ...[-1, 1].map((s) => sphere(scene, c.skin, 0.14, s * 0.32, 0.86, 0.1)),
  ];
  return bakeTemplate(scene, "goblinTemplate", parts);
}
