import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { LAKE_DOCK_X, LAKE_DOCK_Z, LAKE_LEVEL, LAKE_VILLAGE_X, LAKE_VILLAGE_Z, groundHeight, lakeShoreDistance, marshWeight } from "@mmorpg/shared";
import { roadDistance } from "../decor/layout";
import { type Placement, placeAll, seededRandom } from "../decor/thin";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { REEDS } from "./lakeConfig";

/** 湖のまわりを囲む四角（m）。この中で葦の場所を探す */
const AREA = { minX: -1000, maxX: -300, minZ: -340, maxZ: 620 } as const;

/** 葦の1株：細い茎が数本、少しずつ傾いて立ち、いくつかの先に茶色の穂。足元が y=0、高さ 1 */
function reedTemplate(scene: Scene): Mesh {
  const parts: Mesh[] = [];
  const stems: Array<[number, number, number, number]> = [
    [0, 0, 0.05, 1],
    [0.12, 0.06, -0.12, 0.9],
    [-0.1, -0.05, 0.1, 0.85],
    [0.04, -0.12, 0.08, 0.95],
  ];
  stems.forEach(([x, z, tilt, h], i) => {
    const s = paint(CreateBox(`reed-s${i}`, { width: 0.05, height: h, depth: 0.05 }, scene), REEDS.color);
    s.position.set(x, h / 2, z);
    s.rotation.set(tilt, 0, -tilt);
    parts.push(s);
    if (i % 2 === 0) {
      // 穂（いくつかの茎の先だけ）
      const tip = paint(CreateCylinder(`reed-t${i}`, { height: 0.18, diameter: 0.07, tessellation: 4 }, scene), REEDS.tip);
      tip.position.set(x + tilt * h * 0.6, h * 0.92, z - tilt * h * 0.6);
      parts.push(tip);
    }
  });
  return bakeTemplate(scene, "reed", parts);
}

/**
 * 湖岸と湿地に葦を置く（見た目だけ。当たり判定はない）。湿地らしさが高い所ほど密に生える。
 * 村・桟橋・道の上と、海の岸には置かない。quality で数を減らし、0 なら置かない
 */
export function createReeds(scene: Scene, terrain: Terrain, quality: number): void {
  const want = Math.floor(REEDS.count * Math.min(2, quality));
  if (want <= 0) return;
  const rand = seededRandom(20261207);
  const list: Placement[] = [];
  for (let tries = 0; tries < want * 30 && list.length < want; tries++) {
    const x = AREA.minX + rand() * (AREA.maxX - AREA.minX);
    const z = AREA.minZ + rand() * (AREA.maxZ - AREA.minZ);
    const shore = lakeShoreDistance(x, z);
    if (shore < 0) continue;
    const w = marshWeight(x, z);
    if (rand() > w * w) continue;
    if (Math.hypot(x - LAKE_VILLAGE_X, z - LAKE_VILLAGE_Z) < 70 || Math.hypot(x - LAKE_DOCK_X, z - LAKE_DOCK_Z - 6) < 14) continue;
    if (roadDistance(x, z) < 5) continue;
    const ground = groundHeight(terrain.heights, x, z);
    // 海の岸（湖の水面より低い所）には生やさない
    if (ground < LAKE_LEVEL) continue;
    // 何株かが寄り集まって生える
    const n = REEDS.clumpMin + Math.floor(rand() * (REEDS.clumpMax - REEDS.clumpMin + 1));
    for (let k = 0; k < n && list.length < want; k++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * REEDS.clumpRadius;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      const h = REEDS.minHeight + rand() * (REEDS.maxHeight - REEDS.minHeight);
      const s = 0.8 + rand() * 0.6;
      list.push({ x: px, y: groundHeight(terrain.heights, px, pz) - 0.1, z: pz, yaw: rand() * Math.PI * 2, sx: s, sy: h, sz: s });
    }
  }
  placeAll(reedTemplate(scene), list);
}
