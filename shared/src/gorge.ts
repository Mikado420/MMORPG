// 霧の渓谷（D2）の区間と、谷にかかる吊り橋。座標は m（x：東、z：北）。
// 地形図スクリプト（tools/map-01-terrain.py）の渓谷川の上流（霧の帯）と同じ形：川の上流の5点から近く、標高が高いほど渓谷

import { SUSPENSION_BRIDGE, RIVERS } from "./rivers.js";
import { colToWorld, groundHeight, rowToWorld, worldToCol, worldToRow } from "./terrain.js";

/** 0〜1 をなめらかにつなぐ（a > b なら、v が大きいほど 0 に近づく） */
function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** 渓谷の谷筋（渓谷川の上流の5点。マスの番号） */
const GORGE_LINE = RIVERS[0]!.points.slice(0, 5);

/** 谷筋からの距離（マス）が、この値以下なら渓谷らしさが 1、この値以上なら 0 になる */
export const GORGE_NEAR_CELLS = 100;
export const GORGE_FAR_CELLS = 190;
/** 標高（m）が、この値以下なら 0、この値以上なら 1（登るほど渓谷になる） */
export const GORGE_LOW_M = 140;
export const GORGE_HIGH_M = 230;

/** 谷筋までの距離（マス） */
function gorgeDistanceCells(col: number, row: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < GORGE_LINE.length; i++) {
    const [x1, y1] = GORGE_LINE[i]!;
    const [x2, y2] = GORGE_LINE[i + 1]!;
    const vx = x2 - x1;
    const vy = y2 - y1;
    const t = Math.min(1, Math.max(0, ((col - x1) * vx + (row - y1) * vy) / (vx * vx + vy * vy)));
    best = Math.min(best, Math.hypot(col - (x1 + t * vx), row - (y1 + t * vy)));
  }
  return best;
}

/**
 * 霧の渓谷らしさ（0：ほかの区間 〜 1：渓谷の中）。霧を濃くする・空や光を混ぜるのに使う（森と同じ使い方）。
 * height はその場所の地面の高さ（m）。森から坂を登るにつれ、だんだん濃くなる
 */
export function gorgeWeight(x: number, z: number, height: number): number {
  const d = gorgeDistanceCells(worldToCol(x), worldToRow(z));
  return smoothstep(GORGE_FAR_CELLS, GORGE_NEAR_CELLS, d) * smoothstep(GORGE_LOW_M, GORGE_HIGH_M, height);
}

// ---- 吊り橋 ----

/** 吊り橋の板の幅（m）と、歩ける半幅（m。板より少し広く取る）。真ん中がたるむ深さ（m）。板が両端の地面より高い分（m） */
export const SUSPENSION_WIDTH_M = 3;
export const SUSPENSION_WALK_HALF_M = 1.8;
export const SUSPENSION_SAG_M = 5;
export const SUSPENSION_LIFT_M = 0.5;

const P0 = { x: colToWorld(SUSPENSION_BRIDGE.from[0]), z: rowToWorld(SUSPENSION_BRIDGE.from[1]) };
const P1 = { x: colToWorld(SUSPENSION_BRIDGE.to[0]), z: rowToWorld(SUSPENSION_BRIDGE.to[1]) };
const LEN = Math.hypot(P1.x - P0.x, P1.z - P0.z);

/** 吊り橋の両端の位置（m） */
export const SUSPENSION_ENDS = { from: P0, to: P1, length: LEN } as const;

/** 吊り橋の上なら、橋に沿った位置（0〜1）。橋の上でなければ null */
function suspensionAlong(x: number, z: number): number | null {
  const ux = (P1.x - P0.x) / LEN;
  const uz = (P1.z - P0.z) / LEN;
  const dx = x - P0.x;
  const dz = z - P0.z;
  const along = dx * ux + dz * uz;
  const side = dx * -uz + dz * ux;
  if (along < 0 || along > LEN || Math.abs(side) > SUSPENSION_WALK_HALF_M) return null;
  return along / LEN;
}

/** 吊り橋の上か（入れない谷の上でも、橋の上なら歩ける） */
export function onSuspensionBridge(x: number, z: number): boolean {
  return suspensionAlong(x, z) !== null;
}

/** 吊り橋の板の高さ（m）。t は橋に沿った位置（0〜1）、y0・y1 は両端の板の高さ */
export function suspensionHeightAt(y0: number, y1: number, t: number): number {
  return y0 + (y1 - y0) * t - SUSPENSION_SAG_M * 4 * t * (1 - t);
}

/** 吊り橋の両端の板の高さ（m） */
export function suspensionEndHeights(data: Float32Array): [number, number] {
  return [groundHeight(data, P0.x, P0.z) + SUSPENSION_LIFT_M, groundHeight(data, P1.x, P1.z) + SUSPENSION_LIFT_M];
}

/** 吊り橋の上なら板の高さ（m）、橋の上でなければ null */
export function suspensionDeckHeight(data: Float32Array, x: number, z: number): number | null {
  const t = suspensionAlong(x, z);
  if (t === null) return null;
  const [y0, y1] = suspensionEndHeights(data);
  return suspensionHeightAt(y0, y1, t);
}

// ---- ミストドラゴンの霧 ----

/** ミストドラゴンのまわりの霧の濃さ（0〜1）。dist はミストドラゴンまでの距離（m）、radius は mist.radius。半径の 0.6 倍の中は 1、1.4 倍の外は 0 */
export function bossMistLevel(dist: number, radius: number): number {
  return 1 - smoothstep(radius * 0.6, radius * 1.4, dist);
}
