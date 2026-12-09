// D1 ゴブリンの洞窟の地図（B7）。広間（円）と、それをつなぐ狭い通路（帯）でできている。
// 洞窟の中は、外の大陸とは別の座標（m。x：東、z：北）。床は平らで高さ 0。
// 入れる場所の判定は client の予測と server で同じ式を使う

import { PLAYER_RADIUS } from "./constants.js";
import type { EnemyCamp } from "./enemySpawns.js";

/** 広間（中心と半径。半径は壁までの距離） */
export interface CaveHall {
  x: number;
  z: number;
  r: number;
}

/** 通路（2点を結ぶ帯。halfWidth は壁までの距離） */
export interface CaveCorridor {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
}

/** 入口の広間 → 広間1 → 広間2 → 広間3 → ゴブリンロードの広間（最奥）の順に、北へ進む */
export const CAVE_HALLS: readonly CaveHall[] = [
  { x: 0, z: 0, r: 8 },
  { x: 0, z: 30, r: 9 },
  { x: 30, z: 56, r: 10 },
  { x: 30, z: 92, r: 11 },
  { x: 0, z: 128, r: 15 },
];

export const CAVE_CORRIDORS: readonly CaveCorridor[] = [
  { ax: 0, az: 5, bx: 0, bz: 24, halfWidth: 2 },
  { ax: 5, az: 35, bx: 25, bz: 51, halfWidth: 1.8 },
  { ax: 30, az: 64, bx: 30, bz: 84, halfWidth: 2 },
  { ax: 24, az: 100, bx: 7, bz: 117, halfWidth: 2.2 },
];

/** 洞窟に入ったとき・倒れて復活するときに立つ場所（入口の広間）と、そのまわりの散らばり（m） */
export const CAVE_START_X = 0;
export const CAVE_START_Z = 1;
export const CAVE_START_RADIUS = 2.5;

/** 出口（入口の広間の南の端）。ここに近づくと外に出られる */
export const CAVE_EXIT_X = 0;
export const CAVE_EXIT_Z = -5;

/** ゴブリンロードの広間の宝箱と、ゴブリンロードを倒すと開く帰り道の光 */
export const CAVE_CHEST_X = 0;
export const CAVE_CHEST_Z = 138;
export const CAVE_BOSS_EXIT_X = 7;
export const CAVE_BOSS_EXIT_Z = 136;

/** 出口・宝箱に触れる距離（m） */
export const CAVE_EXIT_RANGE = 3;
export const CAVE_CHEST_RANGE = 3;

/** 壁から、キャラの中心が離れていないといけない距離（m） */
const WALL_MARGIN = PLAYER_RADIUS + 0.1;

/** 点 (x, z) から、線分 (ax, az)-(bx, bz) までの距離 */
export function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

/** 広間と通路でできた地図（D1 の洞窟・D2 の遺跡で同じ形） */
export interface DungeonMap {
  halls: readonly CaveHall[];
  corridors: readonly CaveCorridor[];
}

/** その地図の上で立てるか（広間か通路の中で、壁から少し離れている） */
export function mapWalkable(map: DungeonMap, x: number, z: number): boolean {
  for (const h of map.halls) {
    if (Math.hypot(x - h.x, z - h.z) <= h.r - WALL_MARGIN) return true;
  }
  for (const c of map.corridors) {
    if (distToSegment(x, z, c.ax, c.az, c.bx, c.bz) <= c.halfWidth - WALL_MARGIN) return true;
  }
  return false;
}

/** D1 の洞窟の地図 */
export const CAVE_MAP: DungeonMap = { halls: CAVE_HALLS, corridors: CAVE_CORRIDORS };

/** その場所に立てるか（広間か通路の中で、壁から少し離れている） */
export function isCaveWalkable(x: number, z: number): boolean {
  return mapWalkable(CAVE_MAP, x, z);
}

/**
 * 洞窟の敵（広間ごと。group が同じ敵は、1体が気づくと広間の全員が来る）。
 * レベルは奥ほど高い。人数に合わせた強さの倍率は server がかける（shared/src/cave.ts の caveScale）
 */
export const CAVE_CAMPS: readonly EnemyCamp[] = [
  // 広間1：ゴブリンの群れ
  { kind: "goblin", level: 8, x: 0, z: 32, count: 3, spread: 3, facing: Math.PI, group: 1 },
  // 広間2：ゴブリンと、奥から矢を射る弓兵
  { kind: "goblin", level: 9, x: 27, z: 54, count: 2, spread: 2.5, facing: Math.PI, group: 2 },
  { kind: "goblin_archer", level: 9, x: 33, z: 61, count: 2, spread: 3, facing: Math.PI, group: 2 },
  // 広間3：ゴブリン・弓兵と、仲間を回復する呪術師
  { kind: "goblin", level: 10, x: 30, z: 88, count: 2, spread: 2.5, facing: Math.PI, group: 3 },
  { kind: "goblin_archer", level: 10, x: 34, z: 96, count: 1, spread: 0, facing: Math.PI, group: 3 },
  { kind: "goblin_shaman", level: 10, x: 26, z: 97, count: 1, spread: 0, facing: Math.PI, group: 3 },
  // ゴブリンロードの広間：ゴブリンロードと、そばの呪術師
  { kind: "goblin_chief", level: 14, x: 0, z: 130, count: 1, spread: 0, facing: Math.PI, group: 4 },
  { kind: "goblin_shaman", level: 11, x: -6, z: 136, count: 1, spread: 0, facing: Math.PI, group: 4 },
];
