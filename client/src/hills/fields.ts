import { VILLAGE_X, VILLAGE_Z, hillsWeight } from "@mmorpg/shared";
import { roadDistance } from "../decor/layout";
import { FIELDS } from "./hillsConfig";

/** 畑の1区画 */
export interface FieldCell {
  i: number;
  j: number;
  /** 作物の種類（CROP_COLORS の番号） */
  crop: number;
}

const COS = Math.cos(FIELDS.angle);
const SIN = Math.sin(FIELDS.angle);

/** 格子の座標（u：区画の横、v：区画の縦）に直す */
export function toGrid(x: number, z: number): [number, number] {
  return [x * COS + z * SIN, -x * SIN + z * COS];
}

/** 格子の座標を、世界の座標（m）に戻す */
export function fromGrid(u: number, v: number): [number, number] {
  return [u * COS - v * SIN, u * SIN + v * COS];
}

/** 区画ごとに決まる 0〜1 の数（いつも同じ） */
export function cellHash(i: number, j: number, salt: number): number {
  const s = Math.sin(i * 127.1 + j * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 区画 (i, j) が畑なら、その作物。畑でなければ null。中心ほど畑が密になる */
export function fieldOfCell(i: number, j: number): FieldCell | null {
  const [cx, cz] = fromGrid((i + 0.5) * FIELDS.cellW, (j + 0.5) * FIELDS.cellD);
  const w = hillsWeight(cx, cz);
  if (w <= 0.05) return null;
  if (cellHash(i, j, 1) >= FIELDS.density * w ** 1.5) return null;
  if (Math.hypot(cx - VILLAGE_X, cz - VILLAGE_Z) < FIELDS.villageClear) return null;
  if (roadDistance(cx, cz) < FIELDS.roadClear + FIELDS.cellD / 2) return null;
  return { i, j, crop: Math.floor(cellHash(i, j, 2) * 4) };
}

/**
 * (x, z) が畑の中なら、その区画と、区画の中の位置（0〜1。畦道は入らない）。畑でなければ null。
 * 地面の色を塗るのに使う
 */
export function fieldAt(x: number, z: number): { cell: FieldCell; fu: number; fv: number } | null {
  const [u, v] = toGrid(x, z);
  const i = Math.floor(u / FIELDS.cellW);
  const j = Math.floor(v / FIELDS.cellD);
  const lu = u - i * FIELDS.cellW;
  const lv = v - j * FIELDS.cellD;
  const p = FIELDS.path / 2;
  if (lu < p || lu > FIELDS.cellW - p || lv < p || lv > FIELDS.cellD - p) return null;
  const cell = fieldOfCell(i, j);
  if (!cell) return null;
  return { cell, fu: (lu - p) / (FIELDS.cellW - 2 * p), fv: (lv - p) / (FIELDS.cellD - 2 * p) };
}
