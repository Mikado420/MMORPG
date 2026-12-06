// 第1大陸の地形（高さデータの読み取り）。client と server で同じ式を使う
// 座標の決まり：docs/README.md の「座標の決まり」を参照
// x は東向き、z は北向き。高さデータの1行目が北、1列目が西

import { WORLD_HALF_SIZE } from "./constants.js";

/** 高さデータの1辺のマス数 */
export const HEIGHTMAP_SIZE = 1000;

/** 1マスの大きさ（m） */
export const HEIGHTMAP_CELL_M = 2;

/** 海の水面の高さ（m） */
export const SEA_LEVEL = 0;

/** 湖の水面の高さ（m） */
export const LAKE_LEVEL = 24;

/** 水に入ったキャラは、水面からこの深さ（m）より下には沈まない（足元の高さ） */
export const WADE_DEPTH = 1;

/** x（m）を、高さデータの列の位置（マス中心が整数）に直す */
export function worldToCol(x: number): number {
  return (x + WORLD_HALF_SIZE) / HEIGHTMAP_CELL_M - 0.5;
}

/** z（m）を、高さデータの行の位置（マス中心が整数）に直す */
export function worldToRow(z: number): number {
  return (WORLD_HALF_SIZE - z) / HEIGHTMAP_CELL_M - 0.5;
}

/** 列の位置を x（m）に直す */
export function colToWorld(col: number): number {
  return (col + 0.5) * HEIGHTMAP_CELL_M - WORLD_HALF_SIZE;
}

/** 行の位置を z（m）に直す */
export function rowToWorld(row: number): number {
  return WORLD_HALF_SIZE - (row + 0.5) * HEIGHTMAP_CELL_M;
}

/** マスの高さ。範囲の外は端のマスの値 */
export function cellHeight(data: Float32Array, col: number, row: number): number {
  const c = Math.min(HEIGHTMAP_SIZE - 1, Math.max(0, col));
  const r = Math.min(HEIGHTMAP_SIZE - 1, Math.max(0, row));
  return data[r * HEIGHTMAP_SIZE + c]!;
}

/** 地面の高さ（m）。マスの間は4点から補う */
export function groundHeight(data: Float32Array, x: number, z: number): number {
  const fc = worldToCol(x);
  const fr = worldToRow(z);
  const c0 = Math.floor(fc);
  const r0 = Math.floor(fr);
  const tc = fc - c0;
  const tr = fr - r0;
  const top = cellHeight(data, c0, r0) * (1 - tc) + cellHeight(data, c0 + 1, r0) * tc;
  const bottom = cellHeight(data, c0, r0 + 1) * (1 - tc) + cellHeight(data, c0 + 1, r0 + 1) * tc;
  return top * (1 - tr) + bottom * tr;
}

/**
 * そのマスが湖かどうか。
 * 高さデータを作った tools/map-01-terrain.py の湖の式と同じ（川の谷も 24m より低いので、高さでは見分けられない）
 */
export function isLakeCell(col: number, row: number): boolean {
  const dx = col - 170;
  const dy = row - 400;
  const ang = Math.atan2(dy, dx);
  const limit = 1 + 0.1 * Math.sin(3 * ang + 0.7) + 0.06 * Math.sin(7 * ang + 2.1) + 0.04 * Math.sin(11 * ang);
  return (dx / 150) ** 2 + (dy / 170) ** 2 < limit;
}

/** その場所の水面の高さ（m）。海は SEA_LEVEL、湖の中は LAKE_LEVEL */
export function waterLevel(x: number, z: number): number {
  const col = Math.round(worldToCol(x));
  const row = Math.round(worldToRow(z));
  return isLakeCell(col, row) ? LAKE_LEVEL : SEA_LEVEL;
}

/** キャラが立つ高さ（足元、m）。水の中では水面近くに浮かぶ */
export function standHeight(data: Float32Array, x: number, z: number): number {
  return Math.max(groundHeight(data, x, z), waterLevel(x, z) - WADE_DEPTH);
}
