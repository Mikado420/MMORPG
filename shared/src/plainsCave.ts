// D5 草原の小さな洞穴（H8）。ゴブリンの洞窟と同じしくみ（広間と通路、入った人たちだけの部屋）の、短い洞穴。
// 広間は2つ。草原の敵（Lv5〜8）が少しいて、奥に宝箱がある。ボスはいない（入ったときから宝箱を開けられる）

import type { DungeonMap } from "./caveMap.js";
import type { DropRule } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";

/** 外の大陸の側の入口と、出てきたときに立つ場所（m）。草原の西寄り、平らな所 */
export const PLAINS_CAVE_X = -236;
export const PLAINS_CAVE_Z = -302;
export const PLAINS_CAVE_RETURN_X = -236;
export const PLAINS_CAVE_RETURN_Z = -310;

/** 入口の広間 → 広間1 → 広間2（最奥）の順に、北へ進む */
export const PLAINS_CAVE_MAP: DungeonMap = {
  halls: [
    { x: 0, z: 0, r: 7 },
    { x: 0, z: 26, r: 9 },
    { x: 20, z: 54, r: 10 },
  ],
  corridors: [
    { ax: 0, az: 5, bx: 0, bz: 20, halfWidth: 2 },
    { ax: 5, az: 32, bx: 15, bz: 47, halfWidth: 1.8 },
  ],
};

export const PLAINS_CAVE_START = { x: 0, z: 1, radius: 2 };
export const PLAINS_CAVE_EXIT = { x: 0, z: -4 };
/** 奥の宝箱と、そのそばの帰り道の光 */
export const PLAINS_CAVE_CHEST = { x: 20, z: 61 };
export const PLAINS_CAVE_BACK_EXIT = { x: 26, z: 58 };

/** 草原の敵（Lv5〜8）が少し。広間ごとにまとまって動く */
export const PLAINS_CAVE_CAMPS: readonly EnemyCamp[] = [
  { kind: "wild_dog", level: 6, x: 0, z: 28, count: 2, spread: 3, facing: Math.PI, group: 1 },
  { kind: "slime", level: 5, x: -3, z: 24, count: 2, spread: 2, facing: Math.PI, group: 1 },
  { kind: "wild_dog", level: 7, x: 18, z: 56, count: 2, spread: 3, facing: Math.PI, group: 2 },
  { kind: "boar", level: 8, x: 23, z: 51, count: 1, spread: 0, facing: Math.PI, group: 2 },
];

/** 宝箱の中身（開けた人それぞれに入る。レシピ書はなし） */
export const PLAINS_CAVE_CHEST_LOOT: readonly DropRule[] = [
  { item: "potion", chance: 1, min: 2, max: 3 },
  { item: "herb", chance: 1, min: 3, max: 5 },
  { item: "iron_ore", chance: 1, min: 2, max: 3 },
];
