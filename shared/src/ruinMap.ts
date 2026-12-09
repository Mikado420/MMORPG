// D2 湖底の遺跡の地図（C6）。湖の小島の舟着き場（入った所）から、遺跡の入口をくぐって北へ進む。
// 洞窟（caveMap.ts）と同じく、広間（円）と通路（帯）でできていて、外の大陸とは別の座標（m。x：東、z：北）。床の高さは 0。
// 通路のいくつかは仕掛け扉でふさがれていて、床のスイッチを踏むと開く（開いたら、その遺跡では閉じない）。
// 入れる場所の判定は client の予測と server で同じ式を使う

import { mapWalkable, type CaveCorridor, type CaveHall, type DungeonMap } from "./caveMap.js";
import type { RecipeId } from "./craft.js";
import type { DropRule } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";

/** 舟着き場 → 入口の間 → 石兵の間（東に小部屋） → 奥の間 → 番人の間（最奥）の順に、北へ進む */
export const RUIN_HALLS: readonly CaveHall[] = [
  { x: 0, z: 0, r: 9 },
  { x: 0, z: 30, r: 10 },
  { x: 28, z: 58, r: 11 },
  { x: 52, z: 50, r: 6 },
  { x: 28, z: 94, r: 10 },
  { x: 0, z: 130, r: 15 },
];

export const RUIN_CORRIDORS: readonly CaveCorridor[] = [
  { ax: 0, az: 7, bx: 0, bz: 22, halfWidth: 2.2 },
  { ax: 6, az: 37, bx: 22, bz: 52, halfWidth: 2 },
  { ax: 37, az: 55, bx: 47, bz: 51, halfWidth: 1.8 },
  { ax: 28, az: 68, bx: 28, bz: 85, halfWidth: 2 },
  { ax: 23, az: 101, bx: 7, bz: 117, halfWidth: 2.2 },
];

export const RUIN_MAP: DungeonMap = { halls: RUIN_HALLS, corridors: RUIN_CORRIDORS };

/** 仕掛け扉（通路をふさぐ石の扉）。中心から r（m）の中には、閉じているあいだ入れない */
export interface RuinDoor {
  x: number;
  z: number;
  r: number;
  /** 扉の面の向き（通路の向き。ラジアン。見た目に使う） */
  facing: number;
}

/** 床のスイッチ。踏むと、同じ番号の扉が開く */
export interface RuinSwitch {
  x: number;
  z: number;
}

/** 入口の間から石兵の間へ・石兵の間から奥の間への扉 */
export const RUIN_DOORS: readonly RuinDoor[] = [
  { x: 14, z: 44.5, r: 2.4, facing: Math.atan2(16, 15) },
  { x: 28, z: 77, r: 2.4, facing: 0 },
];

/** 扉ごとのスイッチ：入口の間の西の床と、石兵の間の東の小部屋 */
export const RUIN_SWITCHES: readonly RuinSwitch[] = [
  { x: -6, z: 33 },
  { x: 53, z: 50 },
];

/** スイッチを踏んだことになる、スイッチの中心からの距離（m） */
export const RUIN_SWITCH_RANGE = 1.3;

/** 扉がすべて閉じている（入ったときの）状態 */
export function closedRuinDoors(): boolean[] {
  return RUIN_DOORS.map(() => false);
}

/** その場所に立てるか。open[i] が true でない扉の中には入れない */
export function isRuinWalkable(x: number, z: number, open: readonly boolean[]): boolean {
  if (!mapWalkable(RUIN_MAP, x, z)) return false;
  return RUIN_DOORS.every((d, i) => open[i] === true || Math.hypot(x - d.x, z - d.z) >= d.r);
}

/** その場所がスイッチの上なら、そのスイッチの番号（なければ -1） */
export function ruinSwitchAt(x: number, z: number): number {
  return RUIN_SWITCHES.findIndex((s) => Math.hypot(x - s.x, z - s.z) <= RUIN_SWITCH_RANGE);
}

/** 入ったとき・倒れて復活するときに立つ場所（舟着き場）と、そのまわりの散らばり（m） */
export const RUIN_START = { x: 0, z: 1, radius: 2.5 } as const;
/** 舟（舟着き場の南の端）。ここで湖畔の村へ戻れる */
export const RUIN_EXIT = { x: 0, z: -5.5 } as const;
/** 番人の間の宝箱と、番人を倒すと開く帰り道の光 */
export const RUIN_CHEST = { x: 0, z: 141 } as const;
export const RUIN_BOSS_EXIT = { x: 8, z: 139 } as const;

/**
 * 遺跡の敵（広間ごと。group が同じ敵は、1体が気づくと広間の全員が来る）。レベルは奥ほど高い
 */
export const RUIN_CAMPS: readonly EnemyCamp[] = [
  // 入口の間：水の精霊
  { kind: "water_spirit", level: 16, x: 0, z: 35, count: 2, spread: 3, facing: Math.PI, group: 1 },
  // 石兵の間：石兵と水の精霊。東の小部屋のスイッチの前にも石兵
  { kind: "ruin_golem", level: 17, x: 26, z: 58, count: 1, spread: 0, facing: Math.PI, group: 2 },
  { kind: "water_spirit", level: 17, x: 31, z: 64, count: 2, spread: 3, facing: Math.PI, group: 2 },
  { kind: "ruin_golem", level: 18, x: 50, z: 50, count: 1, spread: 0, facing: -Math.PI / 2, group: 3 },
  // 奥の間：石兵2体と水の精霊
  { kind: "ruin_golem", level: 19, x: 28, z: 95, count: 2, spread: 3, facing: Math.PI, group: 4 },
  { kind: "water_spirit", level: 19, x: 32, z: 100, count: 1, spread: 0, facing: Math.PI, group: 4 },
  // 番人の間：遺跡の番人
  { kind: "ruin_guardian", level: 21, x: 0, z: 132, count: 1, spread: 0, facing: Math.PI, group: 5 },
];

/** 宝箱の中身（開けた人それぞれに入る） */
export const RUIN_CHEST_LOOT: readonly DropRule[] = [
  { item: "guardian_core", chance: 1, min: 1, max: 1 },
  { item: "ancient_stone", chance: 1, min: 3, max: 4 },
  { item: "water_essence", chance: 1, min: 2, max: 3 },
];

/** 宝箱のレシピ書（上から順に、まだ覚えていない1つを覚える） */
export const RUIN_RECIPE_BOOKS: readonly RecipeId[] = ["guardian_staff", "stone_armor"];
