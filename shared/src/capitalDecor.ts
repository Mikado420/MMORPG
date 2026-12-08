// 王都の飾りと歩く町の人の決まり（第8段階 H6）。置き場所は王都の中心からの差（m。x＝東、z＝北）。
// 飾りは見た目だけ（当たり判定はない）なので、歩く道をふさがない所に置く。町の人は client だけで動く。
// 動きの数値はここ、見た目（色・大きさ）は client/src/town/decorLook.ts

import { inCapitalObstacle } from "./capitalCollision.js";
import { CAPITAL_X, CAPITAL_Z } from "./capitalLayout.js";
import { FOUNTAIN_RADIUS, PLAZA_X, PLAZA_Z } from "./town.js";

export type CapitalDecorKind = "tree" | "lamp" | "flowerBed" | "barrel" | "crate" | "bench" | "board" | "cart" | "bunting";

/** 画質ごとに残す飾りの段（0：低でも残す、1：中から、2：高だけ） */
export type DecorTier = 0 | 1 | 2;

export interface CapitalDecor {
  kind: CapitalDecorKind;
  /** 王都の中心からの差（m） */
  dx: number;
  dz: number;
  /** 向き（ラジアン。0 が北、π/2 が東） */
  yaw: number;
  tier: DecorTier;
}

/** 通りの上に渡す旗飾りの線（2本の柱の位置）。柱の高さと、旗の線のたるみ・旗の間隔は client の decorLook.ts */
export interface BuntingLine {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  tier: DecorTier;
}

/** 町の人の数（画質ごと）と、動きの数値 */
export const TOWNSFOLK = {
  count: { low: 4, mid: 7, high: 10 },
  /** 歩く速さ（m/秒）・次の目的地を決めるまでの立ち止まる秒数の範囲・目的地を選ぶ半径（m） */
  speed: 1.3,
  pauseMin: 1.5,
  pauseMax: 5,
  roam: 22,
  /** 目的地に着いたとみなす距離（m）と、1歩の長さ（これ以上は進まない。当たりを調べる間隔） */
  arrive: 0.8,
  /** 家・露店・噴水に当たるときに避ける向きを試す角度（ラジアン） */
  turnStep: 0.6,
} as const;

/** 町の人が歩きまわる場所の中心（王都の中心からの差）。人ごとに順に割り当てる */
export const TOWNSFOLK_HOMES: ReadonlyArray<readonly [number, number]> = [
  [0, 70], [6, 52], [-8, 90], [0, 6], [-14, 26], [14, 32],
  [-84, 8], [-98, 6], [-70, 8], [78, 8],
];

const fountain = { x: PLAZA_X - CAPITAL_X, z: PLAZA_Z - CAPITAL_Z };

function buildDecor(): CapitalDecor[] {
  const out: CapitalDecor[] = [];
  const add = (kind: CapitalDecorKind, dx: number, dz: number, yaw: number, tier: DecorTier): void => {
    out.push({ kind, dx, dz, yaw, tier });
  };
  const EAST = Math.PI / 2;
  const WEST = -Math.PI / 2;
  // 北の大通り：両側に街路樹（交互に段を変える）、その間に街灯、ところどころにベンチ
  for (let i = 0, z = 38; z <= 98; z += 10, i++) {
    for (const s of [-1, 1]) add("tree", s * 8.2, z, 0, i % 2 === 0 ? 0 : 1);
    if (i % 2 === 1) for (const s of [-1, 1]) add("lamp", s * 5.2, z, 0, i % 4 === 1 ? 0 : 1);
  }
  for (const z of [50, 74, 98]) for (const s of [-1, 1]) add("bench", s * 9.4, z, s < 0 ? EAST : WEST, 1);
  add("board", -9.2, 42, EAST, 0);
  add("cart", 9.4, 62, WEST, 2);
  add("barrel", 9.6, 86, 0, 1);
  add("barrel", 9.6, 87.6, 0, 2);
  add("crate", -9.6, 92, 0, 2);
  // 広場：噴水のまわりの花壇（街灯の間）と、ベンチ
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const r = FOUNTAIN_RADIUS + 8;
    add("flowerBed", fountain.x + Math.sin(a) * r, fountain.z + Math.cos(a) * r, -a, k % 2 === 0 ? 0 : 1);
  }
  add("bench", 6, 3, 0, 1);
  add("board", 20, 30, WEST, 1);
  // 広場から市場・職人街へ向かう道のわき
  for (const x of [-29, -32]) add("tree", x, 15, 0, 1);
  for (const x of [29, 32]) add("tree", x, 16, 0, 1);
  // 坂道（城へ）の両側に街路樹
  for (const z of [-22, -38, -54]) for (const s of [-1, 1]) add("tree", s * 10.5, z, 0, z === -38 ? 1 : 2);
  // 西の市場：露店の端に樽・木箱・荷馬車・花壇、掲示板
  for (const x of [-118, -58]) {
    add("barrel", x, 20.6, 0, 0);
    add("barrel", x + 1.4, 21.2, 0, 1);
    add("crate", x, -5.2, 0.4, 0);
  }
  add("crate", -118, 18, 0.3, 1);
  add("cart", -88, 25, 0.2, 0);
  add("cart", -100, -10, 3, 2);
  add("board", -57, 5, WEST, 0);
  add("flowerBed", -76, 6, 0, 1);
  add("flowerBed", -100, 6, 0, 2);
  // 東の職人街：薪の樽と木箱、荷馬車
  add("barrel", 62, 10, 0, 0);
  add("crate", 63.5, 10.5, 0.5, 1);
  add("cart", 100, 8, EAST, 1);
  add("crate", 76, 14, 0.2, 2);
  add("board", 57, 1, EAST, 1);
  return out;
}

/** 王都の飾りの一覧（旗飾りは別） */
export const CAPITAL_DECOR: readonly CapitalDecor[] = buildDecor();

/** 旗飾りの線：大通りの上に4本、市場の通りの上に4本、広場の入口に1本 */
export const BUNTING_LINES: readonly BuntingLine[] = [
  ...[44, 64, 84, 96].map((z, i): BuntingLine => ({ ax: -9.5, az: z, bx: 9.5, bz: z, tier: i % 2 === 0 ? 0 : 1 })),
  ...[-106, -94, -82, -70].map((x, i): BuntingLine => ({ ax: x, az: -3, bx: x, bz: 17, tier: i % 2 === 0 ? 0 : 1 })),
  { ax: -20, az: 36, bx: 20, bz: 36, tier: 2 },
];

/** 飾りの柱・街路樹などが、歩く道（建物の中）にめり込んでいないかを調べるための、世界の位置 */
export function decorInsideObstacle(d: { dx: number; dz: number }): boolean {
  return inCapitalObstacle(CAPITAL_X + d.dx, CAPITAL_Z + d.dz);
}
