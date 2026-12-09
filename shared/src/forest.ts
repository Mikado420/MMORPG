// 古樹の森と森の村の配置（C7）。木・建物・茸は見た目だけで、当たり判定はない。
// 座標は m（x：東、z：北）。地形図スクリプト（tools/map-01-terrain.py）の森の重み（forest_w）・森の村（マス x=500、y=300）の座標から求める

import { colToWorld, rowToWorld, worldToCol, worldToRow } from "./terrain.js";
import { lakeShoreDistance } from "./lake.js";
import type { NpcDef } from "./town.js";

/** 森の村の中心（広場） */
export const FOREST_VILLAGE_X = colToWorld(500);
export const FOREST_VILLAGE_Z = rowToWorld(300);

/** 0〜1 をなめらかにつなぐ（a > b なら、v が大きいほど 0 に近づく） */
function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * 境目をゆがめた座標（マスの番号）。地形図スクリプトのノイズ（wx, wy）のかわりに、ゆるい波を重ねる。
 * 区間の境目を、まっすぐな線にしないため
 */
function warped(col: number, row: number): [number, number] {
  const wx = col + 26 * Math.sin(row * 0.021 + 1.3) + 14 * Math.sin(row * 0.057 + col * 0.013);
  const wy = row + 26 * Math.sin(col * 0.017 + 0.4) + 14 * Math.sin(col * 0.049 - row * 0.011 + 2.2);
  return [wx, wy];
}

/** 森の村の空き地（木が生えない）の半径：中は木がなく、外へ向かって森に戻る（マス） */
export const FOREST_CLEARING_INNER = 30;
export const FOREST_CLEARING_OUTER = 50;

/**
 * 古樹の森らしさ（0：草原 〜 1：森の中）。空・霧・光を混ぜるのに使う（森の村の空き地も森に含む）。
 * 地形図スクリプトの forest_w と同じ形：北ほど森で、西は湖、東は高い山（霧の渓谷）で森が切れる。
 * height はその場所の地面の高さ（m）
 */
export function forestWeight(x: number, z: number, height: number): number {
  const col = worldToCol(x);
  const row = worldToRow(z);
  const [wx, wy] = warped(col, row);
  const lakeSoft = smoothstep(24, -16, lakeShoreDistance(x, z));
  let w = smoothstep(480, 360, wy) * smoothstep(200, 260, wx + 60 * smoothstep(300, 100, wy));
  w *= (1 - smoothstep(215, 255, height)) * (1 - lakeSoft) * smoothstep(0, 4, height);
  // 聖域を囲む森（北西）
  const sanctuary = smoothstep(260, 120, Math.hypot(wx - 115, wy - 115)) * 0.9 * smoothstep(0, 4, height);
  return Math.max(w, sanctuary);
}

/**
 * 木の多さ（0：木がない 〜 1：木が密集）。森らしさから、聖域と森の村の空き地を抜いたもの。
 * 森の縁（森らしさが小さい所）は木がまばらになる
 */
export function forestDensity(x: number, z: number, height: number): number {
  const w = forestWeight(x, z, height);
  if (w <= 0) return 0;
  const col = worldToCol(x);
  const row = worldToRow(z);
  const clear =
    smoothstep(80, 45, Math.hypot(col - 115, row - 115)) +
    smoothstep(FOREST_CLEARING_OUTER, FOREST_CLEARING_INNER, Math.hypot(col - 500, row - 300));
  return Math.min(1, Math.max(0, w - clear));
}

/** 森の奥らしさ（0〜1）。奥（北の古樹のほう）へ行くほど 1 に近づく。薄暗さと、光る茸の多さに使う */
export function forestDepth(x: number, z: number, height: number): number {
  return forestWeight(x, z, height) * smoothstep(380, 170, worldToRow(z));
}

/** 森の村の建物の種類（家・調合室・ハーブの店） */
export type ForestBuildingKind = "house" | "alchemy" | "herb";

/** 森の村の建物（村の中心からの位置。w・d・h は幅・奥行き・壁の高さ。priority は設定で減らすときの順） */
export interface ForestBuildingDef {
  kind: ForestBuildingKind;
  dx: number;
  dz: number;
  w: number;
  d: number;
  h: number;
  priority: number;
}

/** 北の街道が村の西を通るので、建物は街道から離して置く */
export const FOREST_BUILDINGS: readonly ForestBuildingDef[] = [
  { kind: "herb", dx: 20, dz: 16, w: 8, d: 7, h: 4, priority: 0 },
  { kind: "alchemy", dx: 22, dz: -14, w: 9, d: 8, h: 4.5, priority: 0 },
  { kind: "house", dx: -34, dz: 18, w: 8, d: 7, h: 4, priority: 0 },
  { kind: "house", dx: -36, dz: -16, w: 8, d: 7, h: 4, priority: 1 },
  { kind: "house", dx: 42, dz: 2, w: 7, d: 6, h: 3.8, priority: 1 },
  { kind: "house", dx: 22, dz: 42, w: 8, d: 7, h: 4, priority: 2 },
  { kind: "house", dx: 18, dz: -40, w: 7, d: 6, h: 3.8, priority: 2 },
  { kind: "house", dx: -30, dz: 44, w: 7, d: 6, h: 3.8, priority: 3 },
];

/** 北の街道の続き：森の村から北西の古樹の根元へのびる道（地形図の道。マスの番号）。見た目だけ */
export const ANCIENT_TREE_ROAD: ReadonlyArray<readonly [number, number]> = (
  [
    [500, 300],
    [492, 230],
    [470, 170],
    [445, 125],
  ] as const
).map(([c, r]) => [colToWorld(c), rowToWorld(r)] as const);

const VILLAGE = { x: FOREST_VILLAGE_X, z: FOREST_VILLAGE_Z };

/** 森の村の人たち（薬草屋・調合師・狩人・子ども） */
export const FOREST_NPCS: readonly NpcDef[] = [
  {
    id: "forest_herbalist", name: "薬草屋 リーネ", role: "herbalist", origin: VILLAGE, dx: 14, dz: 10, wander: 0, priority: 0,
    lines: ["いらっしゃい。アンチドートなら、ここにそろっていますよ。", "マッシドを倒すときは気をつけて。倒れるときにポイズンスポアをまき散らすの。"],
  },
  {
    id: "forest_alchemist", name: "調合師 オルガ", role: "alchemist", origin: VILLAGE, dx: 15, dz: -9, wander: 0, priority: 0,
    lines: ["ここは村の調合室。ハーブと茸から、いろいろな薬を作るのさ。", "ハーブを持っておいで。色を見極めて、いい薬に仕上げてあげよう。"],
  },
  {
    id: "forest_hunter", name: "狩人 ダン", role: "citizen", origin: VILLAGE, dx: 4, dz: 4, wander: 0, priority: 0,
    lines: ["ウッドハウンドは群れで来る。気づいたら囲まれているぞ。背中を見せるな。", "トレントの叩きつけは、腕を振り上げたらすぐ離れろ。足元が割れるほどの力だ。"],
  },
  {
    id: "forest_child", name: "村の子ども ルカ", role: "citizen", origin: VILLAGE, dx: -6, dz: 14, wander: 14, priority: 1,
    lines: ["北の崖の上に、精霊の泉があるんだ。水を飲むと、魔力が戻るんだって！", "森の奥は暗くて、茸がぼんやり光ってるの。"],
  },
  {
    id: "forest_villager", name: "村の人 エマ", role: "citizen", origin: VILLAGE, dx: 6, dz: -22, wander: 16, priority: 2,
    lines: ["東の木こりの野営地には、腕のいい木こりたちがいるわ。", "森をずっと北へ抜けると、海の見える岬に出るのよ。"],
  },
];
