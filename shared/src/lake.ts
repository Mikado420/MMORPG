// 鏡の湖と湖畔の村の配置（C5）。建物・葦・霧は見た目だけで、当たり判定はない。
// 座標は m（x：東、z：北）。地形図スクリプト（tools/map-01-terrain.py）の湖・湖畔の村（マス x=115、y=720）・
// 湖の南の湿地・小舟の航路の座標から求める

import { colToWorld, rowToWorld, worldToCol, worldToRow } from "./terrain.js";
import type { NpcDef } from "./town.js";

/** 湖畔の村の中心（広場） */
export const LAKE_VILLAGE_X = colToWorld(115);
export const LAKE_VILLAGE_Z = rowToWorld(720);

/**
 * 桟橋：湖の南岸の、湖の小島への航路（地形図の点線）が岸に着く所。
 * (LAKE_DOCK_X, LAKE_DOCK_Z) は陸の側の端で、そこから北へ LAKE_DOCK_LENGTH（m）湖へのびる
 */
export const LAKE_DOCK_X = colToWorld(144);
export const LAKE_DOCK_Z = -146;
export const LAKE_DOCK_LENGTH = 16;

/** 船頭の立つ所（桟橋の陸の端のそば）。ここで話しかけると、舟で湖の小島（D2 湖底の遺跡）へ渡る */
export const LAKE_FERRY_X = LAKE_DOCK_X + 2.5;
export const LAKE_FERRY_Z = LAKE_DOCK_Z - 1;

/** 湖の形（地形図の湖の式と同じ。マスの番号） */
const LAKE_COL = 170;
const LAKE_ROW = 400;
const LAKE_RX = 150;
const LAKE_RY = 170;

/**
 * 湖の岸からの距離のめやす（m）。湖の中は負の数。
 * 湖の中心から見たその向きで、岸の線までの距離を測る（真の最短距離より少し長めになるが、雰囲気を混ぜるには十分）
 */
export function lakeShoreDistance(x: number, z: number): number {
  const dx = worldToCol(x) - LAKE_COL;
  const dy = worldToRow(z) - LAKE_ROW;
  const ang = Math.atan2(dy, dx);
  const limit = 1 + 0.1 * Math.sin(3 * ang + 0.7) + 0.06 * Math.sin(7 * ang + 2.1) + 0.04 * Math.sin(11 * ang);
  const rho = Math.sqrt(((dx / LAKE_RX) ** 2 + (dy / LAKE_RY) ** 2) / limit);
  const cells = Math.hypot(dx, dy);
  if (rho < 1e-6) return -LAKE_RX * 2;
  return cells * (1 - 1 / rho) * 2;
}

/** 湖らしさが 1（湖の中）になる岸からの距離と、0（草原）になる距離（m） */
export const LAKE_INNER_M = 80;
export const LAKE_OUTER_M = 250;
/** 湖畔の村のまわりも湖の雰囲気にする：1 になる半径と 0 になる半径（m） */
export const LAKE_VILLAGE_INNER_R = 60;
export const LAKE_VILLAGE_OUTER_R = 220;
/** 境目のゆらぎの幅（m） */
export const LAKE_EDGE_WOBBLE = 30;

/** 湖の南の湿地（地形図の湿地の中心と、湿地が濃い半径・なくなる半径。m） */
export const MARSH_X = colToWorld(185);
export const MARSH_Z = rowToWorld(590);
export const MARSH_INNER_R = 60;
export const MARSH_OUTER_R = 130;
/** 岸のまわりの湿った帯（葦が茂る）の幅（m） */
export const SHORE_BAND_M = 34;

/** 0〜1 をなめらかにつなぐ */
function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * 鏡の湖らしさ（0：草原 〜 1：湖のほとり）。空・霧・光・地面の色を混ぜるのに使う。
 * 岸からの距離で決め、湖畔の村のまわりも含める。境目は角度でゆらしてまっすぐにしない
 */
export function lakeWeight(x: number, z: number): number {
  const a = Math.atan2(z - LAKE_VILLAGE_Z, x - LAKE_VILLAGE_X);
  const wobble = LAKE_EDGE_WOBBLE * (0.6 * Math.sin(3 * a + 1.3) + 0.4 * Math.sin(5 * a + 0.4));
  const shore = smoothstep(LAKE_OUTER_M, LAKE_INNER_M, lakeShoreDistance(x, z) + wobble);
  const village = smoothstep(LAKE_VILLAGE_OUTER_R, LAKE_VILLAGE_INNER_R, Math.hypot(x - LAKE_VILLAGE_X, z - LAKE_VILLAGE_Z) + wobble);
  return Math.max(shore, village);
}

/** 湿地らしさ（0〜1）：湖の南の湿地と、岸のまわりの帯。葦と、ぬかるんだ地面の色に使う（湖の中は 0） */
export function marshWeight(x: number, z: number): number {
  const d = lakeShoreDistance(x, z);
  if (d < 0) return 0;
  const marsh = smoothstep(MARSH_OUTER_R, MARSH_INNER_R, Math.hypot(x - MARSH_X, z - MARSH_Z));
  const band = smoothstep(SHORE_BAND_M, SHORE_BAND_M * 0.3, d);
  return Math.max(marsh, band);
}

/** 湖畔の村の建物の種類（家・釣り具の店・調理場） */
export type LakeBuildingKind = "house" | "tackle" | "kitchen";

/** 湖畔の村の建物（村の中心からの位置。w・d・h は幅・奥行き・壁の高さ。priority は設定で減らすときの順） */
export interface LakeBuildingDef {
  kind: LakeBuildingKind;
  dx: number;
  dz: number;
  w: number;
  d: number;
  h: number;
  priority: number;
}

export const LAKE_BUILDINGS: readonly LakeBuildingDef[] = [
  { kind: "tackle", dx: 16, dz: 18, w: 8, d: 7, h: 4, priority: 0 },
  { kind: "kitchen", dx: -18, dz: 12, w: 7, d: 6, h: 3.2, priority: 0 },
  { kind: "house", dx: -26, dz: -10, w: 8, d: 7, h: 4, priority: 0 },
  { kind: "house", dx: 24, dz: -12, w: 8, d: 7, h: 4, priority: 0 },
  { kind: "house", dx: -4, dz: -28, w: 9, d: 7, h: 4.2, priority: 1 },
  { kind: "house", dx: -36, dz: 26, w: 7, d: 6, h: 3.8, priority: 1 },
  { kind: "house", dx: 4, dz: 34, w: 7, d: 6, h: 3.8, priority: 2 },
  { kind: "house", dx: 36, dz: 8, w: 7, d: 6, h: 3.8, priority: 3 },
];

/** 小道（村から北の桟橋へ）。見た目だけ（m） */
export const DOCK_PATH: ReadonlyArray<readonly [number, number]> = [
  [LAKE_VILLAGE_X + 6, LAKE_VILLAGE_Z + 24],
  [LAKE_VILLAGE_X + 18, LAKE_VILLAGE_Z + 120],
  [LAKE_DOCK_X - 6, LAKE_DOCK_Z - 90],
  [LAKE_DOCK_X, LAKE_DOCK_Z - 4],
];

const VILLAGE = { x: LAKE_VILLAGE_X, z: LAKE_VILLAGE_Z };
const DOCK = { x: LAKE_DOCK_X, z: LAKE_DOCK_Z };

/** 湖畔の村と桟橋の人たち（釣り具の店・料理人・村の人・船頭） */
export const LAKE_NPCS: readonly NpcDef[] = [
  {
    id: "lake_fisher", name: "釣り具屋 ナギ", role: "fisher", origin: VILLAGE, dx: 13, dz: 12, wander: 0, priority: 0,
    lines: ["いらっしゃい。湖の魚は、この店に売っていきな。", "岸に近づくときは気をつけろ。アギトが水の中から飛び出してくるぞ。"],
  },
  {
    id: "lake_cook", name: "湖畔の料理人 ベルタ", role: "citizen", origin: VILLAGE, dx: -14, dz: 8, wander: 0, priority: 0,
    lines: ["ここは村の調理場よ。魚の焼けるいい匂いがするでしょう？", "いつか、あなたにも料理を教えてあげるわね。"],
  },
  {
    id: "lake_villager", name: "村の人 ハンス", role: "citizen", origin: VILLAGE, dx: 2, dz: -6, wander: 14, priority: 1,
    lines: ["朝は湖に霧がかかって、遺跡の尖塔が水面に映るんだ。", "湿地のカエルは舌が長い。つかまると引き寄せられるぞ。"],
  },
  {
    id: "lake_child", name: "村の子ども ミオ", role: "citizen", origin: VILLAGE, dx: -8, dz: 20, wander: 16, priority: 2,
    lines: ["湖の東の森の近くに、古い石が輪になって並んでる所があるの。インプの石の輪っていって、夜は小悪魔が集まるんだって！", "水の精霊は宙に浮いてて、きれいだけど怖いんだよ。"],
  },
  {
    id: "lake_boatman", name: "船頭 ゴウ", role: "boatman", origin: DOCK, dx: LAKE_FERRY_X - LAKE_DOCK_X, dz: LAKE_FERRY_Z - LAKE_DOCK_Z, wander: 0, priority: 0,
    lines: ["湖の小島には、水に沈んだ古い遺跡がある。奥には石の番人が眠っているそうだ。", "渡るなら舟を出そう。そばにいる仲間も一緒に乗れるぞ。"],
  },
];
