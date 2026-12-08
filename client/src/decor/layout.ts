import { ANCIENT_TREE_ROAD, CAPITAL_X, CAPITAL_Z, DOCK_PATH, FOREST_VILLAGE_Z, HARBOR_ROAD } from "@mmorpg/shared";
import { CITY, EAST_ROAD, ROAD, WEST_ROAD } from "./decorConfig";

/** 王都の北門（x=0）から北へのびる街道の中心の x（m）。北門の所では x=0 で、北へ行くほどゆるく蛇行する */
export function roadX(z: number): number {
  const from = CITY.cz + CITY.radiusZ; // 北門の z
  const t = Math.min(1, Math.max(0, (z - from) / 60));
  return ROAD.sway * Math.sin(((z - from) / ROAD.wave) * Math.PI * 2) * t;
}

/**
 * 北の街道の中心線からの横の距離（m）。北門より南（王都の中）と、森の村より北は遠い値を返す
 * （森の村から先は、古樹への道 ANCIENT_TREE_ROAD が続く）
 */
function northRoadDistance(x: number, z: number): number {
  if (z < CITY.cz + CITY.radiusZ - 6) return 9999;
  if (z > FOREST_VILLAGE_Z) return Math.hypot(x - roadX(FOREST_VILLAGE_Z), z - FOREST_VILLAGE_Z);
  return Math.abs(x - roadX(z));
}

/** 点 (x, z) から折れ線までの距離（m） */
function polylineDistance(x: number, z: number, pts: ReadonlyArray<readonly [number, number]>): number {
  let best = Infinity;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [x1, z1] = pts[k]!;
    const [x2, z2] = pts[k + 1]!;
    const vx = x2 - x1;
    const vz = z2 - z1;
    const t = Math.min(1, Math.max(0, ((x - x1) * vx + (z - z1) * vz) / (vx * vx + vz * vz)));
    best = Math.min(best, Math.hypot(x - (x1 + t * vx), z - (z1 + t * vz)));
  }
  return best;
}

/** 折れ線の道と、それを囲む四角（遠い所では折れ線の計算をしない） */
interface Path {
  pts: ReadonlyArray<readonly [number, number]>;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function path(pts: ReadonlyArray<readonly [number, number]>): Path {
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  const m = 30;
  return { pts, minX: Math.min(...xs) - m, maxX: Math.max(...xs) + m, minZ: Math.min(...zs) - m, maxZ: Math.max(...zs) + m };
}

/** 東門から農村への街道、北西の門から湖畔の村への街道、湖畔の村から桟橋への小道、港への坂道、森の村から古樹への道 */
const PATHS: readonly Path[] = [
  path(EAST_ROAD),
  path(WEST_ROAD),
  path(DOCK_PATH),
  // 王都の南東の門から港への坂道
  path(HARBOR_ROAD.map(([x, z]) => [CAPITAL_X + x, CAPITAL_Z + z] as const)),
  // 古樹への道は、北の街道の終わり（森の村）からつなぐ
  path([[roadX(FOREST_VILLAGE_Z), FOREST_VILLAGE_Z], ...ANCIENT_TREE_ROAD.slice(1)]),
];

/** 街道（北の街道と、折れ線の道）の中心線からの距離（m）。王都の中は遠い値を返す */
export function roadDistance(x: number, z: number): number {
  let best = northRoadDistance(x, z);
  if (cityRatio(x, z) < 0.97) return best;
  for (const p of PATHS) {
    if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
    best = Math.min(best, polylineDistance(x, z, p.pts));
  }
  return best;
}

/** 王都の楕円の中での位置（0 が中心、1 が城壁の線） */
export function cityRatio(x: number, z: number): number {
  return Math.hypot((x - CITY.cx) / CITY.radiusX, (z - CITY.cz) / CITY.radiusZ);
}
