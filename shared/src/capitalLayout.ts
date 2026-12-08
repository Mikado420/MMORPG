// 王都の街の作り（第8段階 H5）：城壁・門・城の丘・道・広場・市場・職人街の位置。
// 位置は王都の中心（出現位置 SPAWN_X, SPAWN_Z）からの差（m。x＝東、z＝北）で書く。
// 城の丘と港への坂道の高さは tools/map-01-terrain.py で地形に入れてある（同じ値を使う）

import { SPAWN_X, SPAWN_Z } from "./constants.js";

/** 王都の中心（m） */
export const CAPITAL_X = SPAWN_X;
export const CAPITAL_Z = SPAWN_Z;

/** 城壁（楕円）。半径は東西・南北、厚さ（m） */
export const CAPITAL_WALL = {
  radiusX: 150,
  radiusZ: 104,
  thickness: 3.2,
  /** 見張り塔の半径（m）と、置く間隔（城壁の長さ、m） */
  towerRadius: 4.2,
  towerSpacing: 72,
} as const;

export type CapitalGateId = "north" | "northEast" | "northWest" | "harbor";

export interface CapitalGate {
  id: CapitalGateId;
  /** 楕円のパラメータ角（東が 0、北が π/2） */
  angle: number;
  /** 城壁を空ける幅（m） */
  width: number;
}

/** 港への坂道の折れ線（王都の中心からの差、m）。城の東から南東の小さな門を通って浜の港へ下る */
export const HARBOR_ROAD: ReadonlyArray<readonly [number, number]> = [
  [30, -66], [80, -64], [121, -62], [165, -76], [189, -95], [196, -112], [186, -126], [165, -132], [140, -133],
];

/** 城壁の門。北は凱旋門（幅が広い）、北東・北西は今の位置のまま、南東は港へ下りる小さな門 */
export const CAPITAL_GATES: readonly CapitalGate[] = [
  { id: "north", angle: Math.PI / 2, width: 32 },
  { id: "northEast", angle: Math.PI * 0.27, width: 16 },
  { id: "northWest", angle: Math.PI * 0.73, width: 16 },
  { id: "harbor", angle: Math.atan2(HARBOR_ROAD[2]![1] / CAPITAL_WALL.radiusZ, HARBOR_ROAD[2]![0] / CAPITAL_WALL.radiusX), width: 10 },
];

/** 城壁の上の点（中心からの差、m） */
export function wallPoint(angle: number): { x: number; z: number } {
  return { x: Math.cos(angle) * CAPITAL_WALL.radiusX, z: Math.sin(angle) * CAPITAL_WALL.radiusZ };
}

/** 城の丘：頂上の高さ（m）と、頂上の平らな所（中心からの差） */
export const CASTLE_HILL = { top: 83, halfX: 30, north: -66, south: -98 } as const;

/** 城（丘の頂上）。中心からの差・幅（東西）・奥行き（南北）。正面は北（広場の側） */
export const CASTLE = { dx: 0, dz: -86, w: 48, d: 26 } as const;

/** 城の正面の前庭（北門から歩いて来る目的地） */
export const CASTLE_FRONT = { dx: 0, dz: -66 } as const;

/** 北の凱旋門：門の中心（城壁の北の門）と、通り抜けられる幅・柱の幅・厚さ（m） */
export const TRIUMPH_ARCH = { dx: 0, dz: CAPITAL_WALL.radiusZ, passage: 12, pier: 10, depth: 9 } as const;

/** 広場（噴水と転移の石碑）。中心からの差の範囲 */
export const PLAZA_AREA = { minX: -26, maxX: 26, minZ: -6, maxZ: 40 } as const;
/** 西の市場（露店が並ぶ広場）と、東の職人街の広場 */
export const MARKET_AREA = { minX: -120, maxX: -56, minZ: -12, maxZ: 26 } as const;
export const CRAFT_AREA = { minX: 56, maxX: 112, minZ: -3, maxZ: 18 } as const;

/** 道（家を置かない帯）。折れ線と半分の幅（m） */
export interface Street {
  pts: ReadonlyArray<readonly [number, number]>;
  halfWidth: number;
}

const ne = wallPoint(Math.PI * 0.27);
const nw = wallPoint(Math.PI * 0.73);

export const STREETS: readonly Street[] = [
  // 北の大通り（凱旋門から広場まで）
  { pts: [[0, 30], [0, 112]], halfWidth: 10 },
  // 広場から北東・北西の門へ
  { pts: [[24, 34], [ne.x, ne.z]], halfWidth: 6 },
  { pts: [[-24, 34], [nw.x, nw.z]], halfWidth: 6 },
  // 広場から西の市場・東の職人街へ
  { pts: [[-26, 6], [-58, 6]], halfWidth: 8 },
  { pts: [[26, 7], [58, 7]], halfWidth: 8 },
  // 広場から城への坂道
  { pts: [[0, -6], [0, CASTLE_FRONT.dz]], halfWidth: 8 },
  // 港への坂道（城壁の中のところ）
  { pts: HARBOR_ROAD.slice(0, 3), halfWidth: 7 },
];

/** 点から折れ線までの距離（m） */
export function polylineDistance(x: number, z: number, pts: ReadonlyArray<readonly [number, number]>): number {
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

/** 城壁の楕円の中での位置（0 が中心、1 が城壁の線）。中心からの差で渡す */
export function wallRatio(dx: number, dz: number): number {
  return Math.hypot(dx / CAPITAL_WALL.radiusX, dz / CAPITAL_WALL.radiusZ);
}

/** 城壁の見張り塔の位置（中心からの差）。門のそばには置かない */
export function wallTowers(): Array<{ x: number; z: number }> {
  const { radiusX: a, radiusZ: b, towerSpacing } = CAPITAL_WALL;
  const perimeter = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  const n = Math.round(perimeter / towerSpacing);
  const out: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < n; i++) {
    const p = wallPoint((i / n) * Math.PI * 2 + 0.11);
    if (CAPITAL_GATES.some((g) => { const q = wallPoint(g.angle); return Math.hypot(p.x - q.x, p.z - q.z) < g.width / 2 + 14; })) continue;
    out.push(p);
  }
  return out;
}
