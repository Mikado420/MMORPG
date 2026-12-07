import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { POIS, RIVERS, RIVER_PATHS, STELES, colToWorld, forestDensity, forestDepth, groundHeight, nearestOnPath, rowToWorld } from "@mmorpg/shared";
import { roadDistance } from "../decor/layout";
import { seededRandom } from "../decor/thin";
import { ANCIENT_TREE } from "../landmarks/landmarkConfig";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { FOREST_SCENERY as S, FOREST_TREE_COLORS as C } from "./forestConfig";
import { StreamedSet } from "./streamed";

/** 広葉樹：幹と、重なった低い丸い葉の塊（足元が y=0、高さ約 7m） */
function broadleaf(scene: Scene, leaf: string, name: string): Mesh {
  const trunk = paint(CreateCylinder(`${name}-t`, { height: 3.4, diameterTop: 0.4, diameterBottom: 0.7, tessellation: 5 }, scene), C.trunk);
  trunk.position.y = 1.7;
  const crown = paint(CreateSphere(`${name}-c`, { diameter: 4.4, segments: 3 }, scene), leaf);
  crown.position.y = 4.8;
  crown.scaling.y = 0.85;
  const top = paint(CreateSphere(`${name}-c2`, { diameter: 3, segments: 3 }, scene), leaf);
  top.position.set(0.6, 6.4, -0.3);
  return bakeTemplate(scene, name, [trunk, crown, top]);
}

/** 針葉樹：細い幹と重なった円錐（高さ約 9m） */
function pine(scene: Scene): Mesh {
  const trunk = paint(CreateCylinder("fpine-t", { height: 2, diameter: 0.55, tessellation: 5 }, scene), C.trunk);
  trunk.position.y = 1;
  const parts = [trunk];
  [
    [3.4, 4, 3.2],
    [2.6, 3.4, 5.4],
    [1.6, 2.8, 7.4],
  ].forEach(([d, h, y], i) => {
    const cone = paint(CreateCylinder(`fpine-${i}`, { height: h!, diameterTop: 0, diameterBottom: d!, tessellation: 6 }, scene), C.pine);
    cone.position.y = y!;
    parts.push(cone);
  });
  return bakeTemplate(scene, "forestPine", parts);
}

/** 奥の森の老木：太く高い幹と、大きく広がった暗い葉（高さ約 14m） */
function oldTree(scene: Scene): Mesh {
  const trunk = paint(CreateCylinder("old-t", { height: 8, diameterTop: 1, diameterBottom: 2, tessellation: 6 }, scene), C.trunkOld);
  trunk.position.y = 4;
  const roots = [-1, 1].map((s) => {
    const r = paint(CreateCylinder("old-r", { height: 2.2, diameterTop: 0.3, diameterBottom: 1, tessellation: 4 }, scene), C.trunkOld);
    r.position.set(s * 1, 0.6, 0.3 * s);
    r.rotation.z = s * 0.9;
    return r;
  });
  const crown = paint(CreateSphere("old-c", { diameter: 8, segments: 3 }, scene), C.oldLeaf);
  crown.position.y = 10;
  crown.scaling.y = 0.7;
  const side = paint(CreateSphere("old-c2", { diameter: 5, segments: 3 }, scene), C.leaf[2]);
  side.position.set(2.4, 9, 1);
  return bakeTemplate(scene, "forestOldTree", [trunk, ...roots, crown, side]);
}

/** 低木（森の縁）：地面近くの丸い茂み */
function shrub(scene: Scene): Mesh {
  const a = paint(CreateSphere("shrub-a", { diameter: 1.8, segments: 3 }, scene), C.shrub);
  a.position.y = 0.6;
  a.scaling.y = 0.7;
  const b = paint(CreateSphere("shrub-b", { diameter: 1.2, segments: 3 }, scene), C.young);
  b.position.set(0.7, 0.5, 0.3);
  return bakeTemplate(scene, "forestShrub", [a, b]);
}

/** 道・見どころ・石碑・川・古樹から離れているか（木を立ててよいか） */
function clearOfThings(x: number, z: number): boolean {
  if (roadDistance(x, z) < S.keepRoad) return false;
  for (const p of POIS) if (Math.abs(p.x - x) < S.keepPoi && Math.abs(p.z - z) < S.keepPoi) return false;
  for (const s of Object.values(STELES)) if (Math.hypot(s.x - x, s.z - z) < S.keepPoi) return false;
  const [tc, tr] = ANCIENT_TREE.cell;
  if (Math.hypot(colToWorld(tc) - x, rowToWorld(tr) - z) < S.keepAncientTree) return false;
  for (let k = 0; k < RIVERS.length; k++) {
    const r = RIVERS[k]!;
    if (nearestOnPath(RIVER_PATHS[k]!, x, z).dist < Math.max(r.widthStart, r.widthEnd) / 2 + S.keepRiver) return false;
  }
  return true;
}

/** その場所の地面の傾き（法線の y 成分。1 で平ら） */
function normalY(heights: Float32Array, x: number, z: number): number {
  const dx = groundHeight(heights, x + 1.5, z) - groundHeight(heights, x - 1.5, z);
  const dz = groundHeight(heights, x, z + 1.5) - groundHeight(heights, x, z - 1.5);
  return 1 / Math.hypot(dx / 3, 1, dz / 3);
}

/**
 * 古樹の森の木（広葉樹・針葉樹・奥の老木・縁の低木）。森の縁は木がまばらで低木と若木が混ざり、奥へ行くほど密になる。
 * 見た目だけで当たり判定はない。プレイヤーのまわりだけを描く（StreamedSet）
 */
export class ForestTrees {
  private sets: StreamedSet[];

  constructor(scene: Scene, terrain: Terrain, quality: number) {
    const leaves = C.leaf.map((c, i) => new StreamedSet(broadleaf(scene, c, `forestTree-${i}`), S.bucket));
    const pines = new StreamedSet(pine(scene), S.bucket);
    const olds = new StreamedSet(oldTree(scene), S.bucket);
    const shrubs = new StreamedSet(shrub(scene), S.bucket);
    this.sets = [...leaves, pines, olds, shrubs];
    const q = Math.min(1, quality);
    const rand = seededRandom(20261208);
    const heights = terrain.heights;
    for (let gz = S.minZ; gz < S.maxZ; gz += S.spacing) {
      for (let gx = S.minX; gx < S.maxX; gx += S.spacing) {
        // 格子の中でずらして、並んで見えないようにする
        const x = gx + (rand() - 0.5) * S.spacing * 0.9;
        const z = gz + (rand() - 0.5) * S.spacing * 0.9;
        const r = rand();
        const h = groundHeight(heights, x, z);
        const d = forestDensity(x, z, h);
        if (d <= 0.02) continue;
        const tree = r < d ** 1.3 * S.treeChance * (0.7 + 0.3 * q);
        const bush = !tree && d > 0.08 && d < 0.6 && r < S.shrubChance + d ** 1.3 * S.treeChance;
        if (!tree && !bush) continue;
        if (normalY(heights, x, z) < S.minNormalY || !clearOfThings(x, z)) continue;
        const y = terrain.standHeight(x, z) - 0.1;
        const yaw = rand() * Math.PI * 2;
        if (bush) {
          const s = 0.8 + rand() * 0.7;
          shrubs.add(x, y, z, yaw, s, s, s);
          continue;
        }
        // 森の縁は若木（小さめ）、奥ほど大きい
        const s = (0.6 + 0.5 * d) * (0.85 + rand() * 0.35);
        const deep = forestDepth(x, z, h);
        if (rand() < deep * S.oldTreeChance) olds.add(x, y, z, yaw, s, s * (0.9 + rand() * 0.3), s);
        else if (rand() < 0.25 + deep * 0.3) pines.add(x, y, z, yaw, s, s * (0.9 + rand() * 0.35), s);
        else leaves[Math.floor(rand() * leaves.length)]!.add(x, y, z, yaw, s, s * (0.85 + rand() * 0.3), s);
      }
    }
  }

  /** (x, z) のまわり radius（m）の木だけを描く */
  show(x: number, z: number, radius: number): void {
    for (const set of this.sets) set.show(x, z, radius);
  }

  /** 置いた木の数（テスト・確かめ用） */
  get count(): number {
    return this.sets.reduce((n, s) => n + s.size, 0);
  }
}
