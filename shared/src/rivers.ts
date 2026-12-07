// 川と橋（第1大陸）。位置は地形図の生成スクリプト tools/map-01-terrain.py の座標（マスの番号）を正とする
// 川の水面の描画は client。ここでは「深くて入れない所」と、橋の位置・高さを決める（client と server で同じ式を使う）

import { colToWorld, groundHeight, rowToWorld } from "./terrain.js";

/** 川の定義。points は上流から下流へ並べた（列, 行）。幅は上流端と下流端の値の間を直線でつなぐ */
export interface RiverDef {
  name: string;
  points: ReadonlyArray<readonly [number, number]>;
  /** 川幅（m） */
  widthStart: number;
  widthEnd: number;
  /** この番号の区間（points[i] → points[i+1]）から下流は深くて入れない。なければ points.length */
  deepFromSegment: number;
}

export const RIVERS: readonly RiverDef[] = [
  {
    name: "渓谷川",
    points: [[880, 95], [865, 160], [830, 225], [770, 285], [690, 325], [600, 335], [520, 340], [450, 358], [380, 335], [318, 345], [300, 380]],
    widthStart: 7,
    widthEnd: 18,
    deepFromSegment: 8,
  },
  {
    name: "古樹の小川",
    points: [[435, 150], [400, 205], [345, 250], [295, 270], [262, 262]],
    widthStart: 4,
    widthEnd: 7,
    deepFromSegment: 3,
  },
  {
    name: "湖尻川",
    points: [[185, 565], [200, 640], [195, 720], [220, 800], [250, 880], [262, 955]],
    widthStart: 8,
    widthEnd: 16,
    deepFromSegment: 4,
  },
];

/** 深い所として入れなくなる、川の中心線からの距離（m） */
export const RIVER_DEEP_HALF_WIDTH_M = 4;

/** 水面は、川の中心の地面よりこれだけ高い（m。歩いて渡れる浅さ） */
export const RIVER_SURFACE_ABOVE_BED_M = 0.4;

export interface WorldPoint {
  x: number;
  z: number;
}

/** 川の中心線（ワールド座標 m） */
export const RIVER_PATHS: ReadonlyArray<readonly WorldPoint[]> = RIVERS.map((r) =>
  r.points.map(([c, row]) => ({ x: colToWorld(c), z: rowToWorld(row) })),
);

interface Nearest {
  dist: number;
  seg: number;
  /** 区間の中での位置（0〜1） */
  t: number;
}

/** 点から折れ線までのいちばん近い所 */
export function nearestOnPath(path: readonly WorldPoint[], x: number, z: number): Nearest {
  let best: Nearest = { dist: Infinity, seg: 0, t: 0 };
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!;
    const b = path[i + 1]!;
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
    const dist = Math.hypot(x - (a.x + t * vx), z - (a.z + t * vz));
    if (dist < best.dist) best = { dist, seg: i, t };
  }
  return best;
}

/** 深くて入れない川の中か */
export function isDeepWater(x: number, z: number): boolean {
  for (let k = 0; k < RIVERS.length; k++) {
    const path = RIVER_PATHS[k]!;
    for (let i = RIVERS[k]!.deepFromSegment; i + 1 < path.length; i++) {
      const a = path[i]!;
      const b = path[i + 1]!;
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
      if (Math.hypot(x - (a.x + t * vx), z - (a.z + t * vz)) < RIVER_DEEP_HALF_WIDTH_M) return true;
    }
  }
  return false;
}

// ---- 橋 ----

/** 橋の長さ（川をまたぐ向き）と幅（m） */
export const BRIDGE_LENGTH_M = 36;
export const BRIDGE_WIDTH_M = 6;
/** 橋の板が、両端の地面より高い分（m） */
export const BRIDGE_DECK_LIFT_M = 0.25;

export interface Bridge {
  name: string;
  /** 渡る川（RIVERS の番号） */
  river: number;
  x: number;
  z: number;
  /** 橋の向き（川に直角、長さ 1） */
  ax: number;
  az: number;
}

/** 橋の置き場所（地形図スクリプトの橋の座標）。いちばん近い川の中心線に合わせて向きを決める */
const BRIDGE_SPOTS: ReadonlyArray<{ name: string; river: number; cell: readonly [number, number] }> = [
  { name: "森の入口の橋", river: 0, cell: [502, 340] },
  { name: "渓谷の橋", river: 0, cell: [765, 290] },
  { name: "湖尻川の北の橋", river: 2, cell: [198, 645] },
  { name: "湖尻川の南の橋", river: 2, cell: [228, 790] },
];

export const BRIDGES: readonly Bridge[] = BRIDGE_SPOTS.map((s) => {
  const path = RIVER_PATHS[s.river]!;
  const n = nearestOnPath(path, colToWorld(s.cell[0]), rowToWorld(s.cell[1]));
  const a = path[n.seg]!;
  const b = path[n.seg + 1]!;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return {
    name: s.name,
    river: s.river,
    x: a.x + (b.x - a.x) * n.t,
    z: a.z + (b.z - a.z) * n.t,
    // 川の向きに直角
    ax: -(b.z - a.z) / len,
    az: (b.x - a.x) / len,
  };
});

/** 吊り橋（霧の渓谷の谷の上。歩いて渡れる。形・高さは gorge.ts）。両端（谷の縁の入れる所）の座標（マスの番号） */
export const SUSPENSION_BRIDGE = { from: [818, 174], to: [884, 207] } as const;

/** 橋の両端の地面の高さ（m）。[自分から見て -方向の端, +方向の端] */
export function bridgeEndHeights(data: Float32Array, b: Bridge): [number, number] {
  const h = BRIDGE_LENGTH_M / 2;
  return [groundHeight(data, b.x - b.ax * h, b.z - b.az * h), groundHeight(data, b.x + b.ax * h, b.z + b.az * h)];
}

/** 橋の上なら板の高さ（m）、橋の上でなければ null */
export function bridgeDeckHeight(data: Float32Array, x: number, z: number): number | null {
  for (const b of BRIDGES) {
    const dx = x - b.x;
    const dz = z - b.z;
    const along = dx * b.ax + dz * b.az;
    const side = dx * -b.az + dz * b.ax;
    if (Math.abs(along) > BRIDGE_LENGTH_M / 2 || Math.abs(side) > BRIDGE_WIDTH_M / 2) continue;
    const [h0, h1] = bridgeEndHeights(data, b);
    const t = along / BRIDGE_LENGTH_M + 0.5;
    return h0 + (h1 - h0) * t + BRIDGE_DECK_LIFT_M;
  }
  return null;
}

/** 川の水面の高さ（m）：中心線の上流から下流へ、地面に沿って下る。サンプルごとの値を返す */
export function riverSurfaceHeights(data: Float32Array, path: readonly WorldPoint[]): number[] {
  const raw = path.map((p) => groundHeight(data, p.x, p.z) + RIVER_SURFACE_ABOVE_BED_M);
  // 小さなでこぼこをならす（前後 2 点の平均を 3 回）
  let cur = raw;
  for (let pass = 0; pass < 3; pass++) {
    cur = cur.map((v, i) => {
      const lo = Math.max(0, i - 2);
      const hi = Math.min(cur.length - 1, i + 2);
      let sum = 0;
      for (let k = lo; k <= hi; k++) sum += cur[k]!;
      return sum / (hi - lo + 1);
    });
  }
  return cur;
}

/** 川の中心線を一定の間隔（m）で並べ直した点と、川幅（m） */
export function resampleRiver(index: number, stepM: number): Array<WorldPoint & { width: number }> {
  const path = RIVER_PATHS[index]!;
  const def = RIVERS[index]!;
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) total += Math.hypot(path[i + 1]!.x - path[i]!.x, path[i + 1]!.z - path[i]!.z);
  const out: Array<WorldPoint & { width: number }> = [];
  const n = Math.max(2, Math.ceil(total / stepM));
  let seg = 0;
  let segStart = 0;
  for (let k = 0; k <= n; k++) {
    const d = (k / n) * total;
    for (;;) {
      const a = path[seg]!;
      const b = path[seg + 1]!;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (d <= segStart + len || seg + 2 >= path.length) {
        const t = len > 0 ? Math.min(1, (d - segStart) / len) : 0;
        out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, width: def.widthStart + (def.widthEnd - def.widthStart) * (d / total) });
        break;
      }
      segStart += len;
      seg++;
    }
  }
  return out;
}
