import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { SCARECROW_X, SCARECROW_Z, expandCamps, hillsWeight } from "@mmorpg/shared";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { DECOR_COLORS, MEADOW } from "./decorConfig";
import { cityRatio, roadDistance } from "./layout";
import { type Placement, placeAll, seededRandom } from "./thin";

/** 丸い木（幹＋丸い葉）。足元が y=0 */
function roundTree(scene: Scene, leaf: string, name: string): Mesh {
  const trunk = paint(CreateCylinder(`${name}-t`, { height: 2.4, diameterTop: 0.35, diameterBottom: 0.55, tessellation: 5 }, scene), DECOR_COLORS.trunk);
  trunk.position.y = 1.2;
  const crown = paint(CreateSphere(`${name}-c`, { diameter: 3.4, segments: 4 }, scene), leaf);
  crown.position.y = 3.6;
  crown.scaling.y = 0.9;
  const top = paint(CreateSphere(`${name}-c2`, { diameter: 2.2, segments: 3 }, scene), leaf);
  top.position.set(0.5, 4.8, 0.2);
  return bakeTemplate(scene, name, [trunk, crown, top]);
}

/** 針葉樹（幹＋重なった円錐） */
function pineTree(scene: Scene): Mesh {
  const trunk = paint(CreateCylinder("pine-t", { height: 1.6, diameter: 0.5, tessellation: 5 }, scene), DECOR_COLORS.trunk);
  trunk.position.y = 0.8;
  const parts = [trunk];
  [
    [2.4, 3.2, 2.6],
    [1.8, 2.8, 4.3],
    [1.2, 2.4, 5.8],
  ].forEach(([d, h, y], i) => {
    const cone = paint(CreateCylinder(`pine-${i}`, { height: h!, diameterTop: 0, diameterBottom: d!, tessellation: 6 }, scene), DECOR_COLORS.pine);
    cone.position.y = y!;
    parts.push(cone);
  });
  return bakeTemplate(scene, "pine", parts);
}

/** 花のひとかたまり（細い茎の先に小さな花を数本）。色ごとに1つ作る */
function flowerClump(scene: Scene, color: string, index: number): Mesh {
  const parts: Mesh[] = [];
  const spots: [number, number, number][] = [
    [0, 0, 0.32],
    [0.35, 0.2, 0.26],
    [-0.3, 0.25, 0.3],
    [0.1, -0.35, 0.24],
    [-0.25, -0.2, 0.28],
  ];
  spots.forEach(([x, z, h], i) => {
    const stem = paint(CreateCylinder(`fs-${index}-${i}`, { height: h, diameter: 0.04, tessellation: 3 }, scene), DECOR_COLORS.stem);
    stem.position.set(x, h / 2, z);
    const head = paint(CreateSphere(`fh-${index}-${i}`, { diameter: 0.2, segments: 3 }, scene), color);
    head.position.set(x, h + 0.04, z);
    parts.push(stem, head);
  });
  return bakeTemplate(scene, `flower-${index}`, parts, 0.15);
}

/** 敵の出現位置・かかしに近すぎないか */
function nearEnemy(x: number, z: number, keep: number): boolean {
  if (Math.hypot(x - SCARECROW_X, z - SCARECROW_Z) < keep) return true;
  return expandCamps().some((s) => Math.hypot(x - s.x, z - s.z) < keep);
}

/** 木・花を置いてよい場所か（地面が平らで海から離れ、王都の中でも街道の上でも敵のそばでもない） */
function canPlace(terrain: Terrain, x: number, z: number, keepRoad: number): boolean {
  if (cityRatio(x, z) < 1.12) return false;
  if (roadDistance(x, z) < keepRoad) return false;
  if (nearEnemy(x, z, MEADOW.keepOutEnemy)) return false;
  const h = terrain.standHeight(x, z);
  if (h < MEADOW.minHeight) return false;
  const dx = terrain.standHeight(x + 1.5, z) - terrain.standHeight(x - 1.5, z);
  const dz = terrain.standHeight(x, z + 1.5) - terrain.standHeight(x, z - 1.5);
  return 1 / Math.hypot(dx / 3, 1, dz / 3) >= MEADOW.minNormalY;
}

/**
 * 草原の木立と花畑を置く。quality（0〜2）で数を増減できる。
 * 見た目だけで当たり判定はなく、敵の出現位置・街道・王都の中には置かない
 */
export function createMeadowDecor(scene: Scene, terrain: Terrain, quality: number): void {
  if (quality <= 0) return;
  const rand = seededRandom(20240601);
  const between = (a: number, b: number) => a + (b - a) * rand();

  // 木立：まず木立の中心を選び、そのまわりに木を散らす
  const bins: Placement[][] = [[], [], [], []]; // 丸い木3種＋針葉樹
  const groves = Math.round(MEADOW.groves * quality);
  for (let g = 0, tries = 0; g < groves && tries < groves * 30; tries++) {
    const gx = between(MEADOW.minX, MEADOW.maxX);
    const gz = between(MEADOW.minZ, MEADOW.maxZ);
    if (!canPlace(terrain, gx, gz, MEADOW.keepOutRoad + 4)) continue;
    g++;
    // 風車の丘に近づくほど木立が減る（場所は選んだまま、木を置かない）
    if (rand() < hillsWeight(gx, gz) * 1.5) continue;
    const pine = rand() < 0.3;
    for (let i = 0; i < MEADOW.treesPerGrove; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * MEADOW.groveRadius;
      const x = gx + Math.cos(a) * r;
      const z = gz + Math.sin(a) * r;
      if (!canPlace(terrain, x, z, MEADOW.keepOutRoad)) continue;
      const s = between(0.8, 1.35);
      const kind = pine ? 3 : Math.floor(rand() * 3);
      bins[kind]!.push({ x, y: terrain.standHeight(x, z), z, yaw: rand() * 6.28, sx: s, sy: s * between(0.9, 1.2), sz: s });
    }
  }
  DECOR_COLORS.leaf.forEach((c, i) => placeAll(roundTree(scene, c, `tree-${i}`), bins[i]!));
  placeAll(pineTree(scene), bins[3]!);

  // 花畑：色ごとの花のかたまりを、パッチのまわりに散らす
  const flowers: Placement[][] = DECOR_COLORS.flowers.map(() => []);
  const patches = Math.round(MEADOW.flowerPatches * quality);
  for (let p = 0, tries = 0; p < patches && tries < patches * 30; tries++) {
    const px = between(MEADOW.minX * 0.7, MEADOW.maxX * 0.7);
    const pz = between(MEADOW.minZ, MEADOW.maxZ * 0.6);
    if (!canPlace(terrain, px, pz, MEADOW.keepOutRoad)) continue;
    p++;
    if (rand() < hillsWeight(px, pz) * 1.5) continue;
    const main = Math.floor(rand() * flowers.length);
    for (let i = 0; i < MEADOW.flowersPerPatch; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * MEADOW.patchRadius;
      const x = px + Math.cos(a) * r;
      const z = pz + Math.sin(a) * r;
      if (!canPlace(terrain, x, z, MEADOW.keepOutRoad)) continue;
      const s = between(1.8, 3);
      flowers[rand() < 0.7 ? main : Math.floor(rand() * flowers.length)]!.push({
        x, y: terrain.standHeight(x, z), z, yaw: rand() * 6.28, sx: s, sy: s, sz: s,
      });
    }
  }
  DECOR_COLORS.flowers.forEach((c, i) => placeAll(flowerClump(scene, c, i), flowers[i]!));
}

