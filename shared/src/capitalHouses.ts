// 王都の家並み（第8段階 H5）。通りにそって家を密に並べる（北は大通りに平行な列、南の丘の斜面は段々の列）。
// 道・広場・市場・職人街・城・門・名前のある建物にかからない所にだけ置く。並びは毎回同じ（決まった乱数）。
// 家は見た目と当たり判定（capitalCollision.ts）の両方で使う

import {
  CAPITAL_GATES,
  CAPITAL_X,
  CAPITAL_Z,
  CASTLE,
  CRAFT_AREA,
  MARKET_AREA,
  PLAZA_AREA,
  STREETS,
  polylineDistance,
  wallPoint,
  wallRatio,
} from "./capitalLayout.js";
import { BUILDINGS, PLAZA_X, PLAZA_Z } from "./town.js";

/** 家の大きさの数値（m） */
export const HOUSE = {
  /** 奥行き */
  depth: 9,
  /** 幅の範囲 */
  minWidth: 7,
  maxWidth: 10,
  /** 1階ぶんの高さ */
  floorHeight: 3.2,
  /** 隣の家とのすき間と、ときどき空ける路地の幅 */
  gap: 0.6,
  alley: 3.2,
  /** 路地を空ける割合 */
  alleyRate: 0.22,
  /** 城壁の内側に空ける割合（楕円の位置。1 が城壁） */
  maxWallRatio: 0.9,
  /** 道・広場から離す距離 */
  streetMargin: 1.5,
  /** 名前のある建物・門から離す距離 */
  buildingMargin: 3,
  gateMargin: 8,
} as const;

export interface HouseDef {
  /** 家の中心（m） */
  x: number;
  z: number;
  /** 幅（正面の横）・奥行き・壁の高さ（m） */
  w: number;
  d: number;
  h: number;
  /** 正面の向き（ラジアン。0 が北） */
  yaw: number;
  floors: number;
  /** 壁の色・屋根の色・窓の形の番号（見た目だけ） */
  wall: number;
  roof: number;
  style: number;
}

/** 向きのそろった四角（中心からの差、m） */
interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function overlaps(a: Box, b: Box, margin: number): boolean {
  return a.minX < b.maxX + margin && a.maxX > b.minX - margin && a.minZ < b.maxZ + margin && a.maxZ > b.minZ - margin;
}

/** 名前のある建物と城の四角（中心からの差）。向きは東西南北のどれかなので、幅と奥行きを入れ替えるだけ */
function landmarkBoxes(): Box[] {
  const out: Box[] = BUILDINGS.map((b) => {
    const side = Math.abs(Math.sin(b.yaw)) > 0.5;
    const hx = (side ? b.d : b.w) / 2;
    const hz = (side ? b.w : b.d) / 2;
    const cx = PLAZA_X + b.dx - CAPITAL_X;
    const cz = PLAZA_Z + b.dz - CAPITAL_Z;
    return { minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz };
  });
  out.push({ minX: CASTLE.dx - CASTLE.w / 2 - 8, maxX: CASTLE.dx + CASTLE.w / 2 + 8, minZ: CASTLE.dz - CASTLE.d / 2 - 8, maxZ: CASTLE.dz + CASTLE.d / 2 + 8 });
  return out;
}

function fits(b: Box, placed: readonly Box[], landmarks: readonly Box[]): boolean {
  const pts: Array<[number, number]> = [];
  for (const fx of [0, 0.25, 0.5, 0.75, 1]) for (const fz of [0, 0.5, 1]) pts.push([b.minX + (b.maxX - b.minX) * fx, b.minZ + (b.maxZ - b.minZ) * fz]);
  if (pts.some(([x, z]) => wallRatio(x, z) > HOUSE.maxWallRatio)) return false;
  for (const s of STREETS) if (pts.some(([x, z]) => polylineDistance(x, z, s.pts) < s.halfWidth + HOUSE.streetMargin)) return false;
  for (const a of [PLAZA_AREA, MARKET_AREA, CRAFT_AREA]) if (overlaps(b, a, HOUSE.streetMargin)) return false;
  if (landmarks.some((l) => overlaps(b, l, HOUSE.buildingMargin))) return false;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  if (CAPITAL_GATES.some((g) => { const p = wallPoint(g.angle); return Math.hypot(cx - p.x, cz - p.z) < g.width / 2 + HOUSE.gateMargin; })) return false;
  return !placed.some((p) => overlaps(b, p, -0.1));
}

/** 決まった並びの乱数（同じ番号なら同じ並び） */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 家の列：正面の線（a→b）と、正面の向き（単位の向き fx, fz）。家は正面の線から後ろへ奥行きぶん伸びる */
interface Row {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  fx: number;
  fz: number;
}

function rows(): Row[] {
  const out: Row[] = [];
  // 北：大通りに平行な列。大通りに向く列・背中合わせの列・細い通りをはさむ列
  const north: Array<[number, number]> = [[12, -1], [30.5, 1], [36.5, -1], [54.5, 1]];
  for (const s of [-1, 1]) for (const [x, f] of north) out.push({ ax: s * x, az: 28, bx: s * x, bz: 102, fx: f * s, fz: 0 });
  // 北の東西（市場・職人街の北）：東西に長い列。背中合わせの列と、細い通りをはさむ列
  const middle: Array<[number, number]> = [[29, -1], [47, 1], [53, -1], [71, 1], [77, -1], [95, 1]];
  for (const s of [-1, 1]) for (const [z, f] of middle) out.push({ ax: s * 58, az: z, bx: s * 148, bz: z, fx: 0, fz: f });
  // 南：丘の斜面の段々の列（北＝広場の側を向く）
  for (const z of [-15, -30, -45, -60, -75, -90]) for (const s of [-1, 1]) out.push({ ax: s * 4, az: z, bx: s * 148, bz: z, fx: 0, fz: 1 });
  return out;
}

function buildHouses(): HouseDef[] {
  const rnd = seeded(20261208);
  const landmarks = landmarkBoxes();
  const placed: Box[] = [];
  const out: HouseDef[] = [];
  for (const r of rows()) {
    const len = Math.hypot(r.bx - r.ax, r.bz - r.az);
    const ux = (r.bx - r.ax) / len;
    const uz = (r.bz - r.az) / len;
    let t = rnd() * 2;
    while (t < len) {
      const w = HOUSE.minWidth + rnd() * (HOUSE.maxWidth - HOUSE.minWidth);
      const d = HOUSE.depth;
      const mid = t + w / 2;
      const cx = r.ax + ux * mid - r.fx * (d / 2);
      const cz = r.az + uz * mid - r.fz * (d / 2);
      const hx = Math.abs(ux) * w / 2 + Math.abs(r.fx) * d / 2;
      const hz = Math.abs(uz) * w / 2 + Math.abs(r.fz) * d / 2;
      const box = { minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz };
      const floors = rnd() < 0.55 ? 3 : 4;
      const look = rnd();
      if (fits(box, placed, landmarks)) {
        placed.push(box);
        out.push({
          x: CAPITAL_X + cx,
          z: CAPITAL_Z + cz,
          w,
          d,
          h: floors * HOUSE.floorHeight + 0.8,
          yaw: Math.atan2(r.fx, r.fz),
          floors,
          wall: Math.floor(look * 97) % 7,
          roof: Math.floor(look * 131) % 4,
          style: Math.floor(look * 53) % 4,
        });
      }
      t += w + (rnd() < HOUSE.alleyRate ? HOUSE.alley : HOUSE.gap);
    }
  }
  return out;
}

/** 王都の家（約150軒） */
export const HOUSES: readonly HouseDef[] = buildHouses();
