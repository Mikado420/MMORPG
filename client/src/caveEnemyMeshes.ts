import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { bakeTemplate, paint } from "./modelKit";
import { ENEMY_LOOK } from "./sceneConfig";

// ゴブリンの洞窟の敵の見た目（弓兵・呪術師・ゴブリンロード）。どれも足元が y=0、前が +z

/** ゴブリンの体（頭・耳・目・足・手）。服や持ち物は呼ぶ側で足す */
function goblinBody(scene: Scene, skin: string, eye: string, cloth: string): Mesh[] {
  const robe = paint(CreateBox("gobRobe", { width: 0.52, height: 0.5, depth: 0.4 }, scene), cloth);
  robe.position.y = 0.62;
  return [
    sphere(scene, skin, 0.5, 0, 0.82, 0, 1, 1.1, 0.85),
    sphere(scene, skin, 0.52, 0, 1.32, 0.04),
    cone(scene, skin, 0.32, 0.14, -0.3, 1.38, 0, 0, 1.3),
    cone(scene, skin, 0.32, 0.14, 0.3, 1.38, 0, 0, -1.3),
    ...[-1, 1].map((s) => sphere(scene, eye, 0.09, s * 0.11, 1.38, 0.24)),
    robe,
    ...[-1, 1].map((s) => leg(scene, skin, 0.5, 0.13, s * 0.12, 0)),
    ...[-1, 1].map((s) => sphere(scene, skin, 0.14, s * 0.32, 0.86, 0.1)),
  ];
}

/** ゴブリンアーチャー：頭巾をかぶり、弓と背中の矢筒を持つ */
export function buildGoblinArcher(scene: Scene): Mesh {
  const c = ENEMY_LOOK.goblinArcher;
  const hood = cone(scene, c.hood, 0.5, 0.62, 0, 1.62, -0.02);
  const bow = paint(CreateTorus("archerBow", { diameter: 0.9, thickness: 0.05, tessellation: 12 }, scene), c.bow);
  bow.scaling.set(0.4, 1, 1);
  bow.rotation.z = Math.PI / 2;
  bow.position.set(-0.36, 0.95, 0.3);
  const string = paint(CreateCylinder("archerString", { height: 0.85, diameter: 0.02, tessellation: 3 }, scene), c.string);
  string.position.set(-0.36, 0.95, 0.22);
  const quiver = paint(CreateCylinder("archerQuiver", { height: 0.55, diameter: 0.18, tessellation: 6 }, scene), c.quiver);
  quiver.position.set(0.12, 1.05, -0.28);
  quiver.rotation.z = 0.35;
  return bakeTemplate(scene, "goblinArcherTemplate", [...goblinBody(scene, c.skin, c.eye, c.hood), hood, bow, string, quiver]);
}

/** ゴブリンメイジ：紫の衣、骨の飾りと、光る玉の付いた杖 */
export function buildGoblinShaman(scene: Scene): Mesh {
  const c = ENEMY_LOOK.goblinShaman;
  const skirt = paint(CreateCylinder("shamanSkirt", { height: 0.55, diameterTop: 0.4, diameterBottom: 0.7, tessellation: 8 }, scene), c.robe);
  skirt.position.y = 0.3;
  const staff = paint(CreateCylinder("shamanStaff", { height: 1.7, diameter: 0.07, tessellation: 5 }, scene), c.staff);
  staff.position.set(0.4, 0.85, 0.15);
  const skull = sphere(scene, c.skull, 0.2, 0.4, 1.75, 0.15);
  const orb = sphere(scene, c.orb, 0.16, 0.4, 1.95, 0.15);
  const necklace = sphere(scene, c.skull, 0.1, 0, 1.08, 0.24);
  return bakeTemplate(scene, "goblinShamanTemplate", [...goblinBody(scene, c.skin, c.eye, c.robe), skirt, staff, skull, orb, necklace]);
}

/** ゴブリンロード：大きな体に革の鎧、角飾りの冠と、とげの付いた大きな棍棒 */
export function buildGoblinChief(scene: Scene): Mesh {
  const c = ENEMY_LOOK.goblinChief;
  const club = paint(CreateCylinder("chiefClub", { height: 1.3, diameterTop: 0.36, diameterBottom: 0.12, tessellation: 6 }, scene), c.club);
  club.position.set(0.42, 1.0, 0.25);
  club.rotation.x = 0.8;
  const spikes = [0, 1, 2].map((i) => cone(scene, c.spike, 0.16, 0.08, 0.42 + (i - 1) * 0.12, 1.42, 0.72, 0.8));
  const crown = paint(CreateCylinder("chiefCrown", { height: 0.12, diameter: 0.5, tessellation: 8 }, scene), c.gold);
  crown.position.set(0, 1.56, 0.04);
  const horns = [-1, 1].map((s) => cone(scene, c.horn, 0.42, 0.14, s * 0.2, 1.78, 0.02, 0, -s * 0.5));
  const belt = paint(CreateBox("chiefBelt", { width: 0.56, height: 0.08, depth: 0.44 }, scene), c.gold);
  belt.position.y = 0.6;
  const parts = [...goblinBody(scene, c.skin, c.eye, c.armor), club, ...spikes, crown, ...horns, belt];
  const mesh = bakeTemplate(scene, "goblinChiefTemplate", parts);
  // 当たり判定（ゴブリンの2倍）に合わせて大きくする
  mesh.scaling.set(1.8, 1.8, 1.8);
  mesh.bakeCurrentTransformIntoVertices();
  return mesh;
}
