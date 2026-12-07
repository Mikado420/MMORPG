// ダンジョン（入った人たちだけの部屋）の一覧（C6）：D1 ゴブリンの洞窟と D2 湖底の遺跡。
// 外の大陸の入口・戻る場所と、中の地図・宝箱などをまとめる。どのダンジョンかは洞窟の番号の前に付く（D1 は付かない）

import {
  CAVE_BOSS_EXIT_X,
  CAVE_BOSS_EXIT_Z,
  CAVE_CAMPS,
  CAVE_CHEST_X,
  CAVE_CHEST_Z,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_MAP,
  CAVE_START_RADIUS,
  CAVE_START_X,
  CAVE_START_Z,
  type DungeonMap,
} from "./caveMap.js";
import {
  CAVE_CHEST_LOOT,
  CAVE_ENTER_RANGE,
  CAVE_ENTRANCE_X,
  CAVE_ENTRANCE_Z,
  CAVE_GROUP_RANGE,
  CAVE_RECIPE_BOOKS,
  CAVE_RETURN_X,
  CAVE_RETURN_Z,
} from "./cave.js";
import type { RecipeId } from "./craft.js";
import type { DropRule } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";
import { LAKE_FERRY_X, LAKE_FERRY_Z } from "./lake.js";
import { RUIN_BOSS_EXIT, RUIN_CAMPS, RUIN_CHEST, RUIN_CHEST_LOOT, RUIN_EXIT, RUIN_MAP, RUIN_RECIPE_BOOKS, RUIN_START } from "./ruinMap.js";

/** ダンジョンの種類 */
export type DungeonId = "d1" | "d2";

export function isDungeonId(v: unknown): v is DungeonId {
  return v === "d1" || v === "d2";
}

/** 外の大陸の側（入口と、出口から出たときに立つ場所） */
export interface DungeonEntrance {
  name: string;
  /** ここから enterRange（m）以内なら入れる（D2 は船頭のそば） */
  x: number;
  z: number;
  enterRange: number;
  /** 入るとき、ここから groupRange（m）以内にいる人は、同じ部屋に後から入れる（一緒に来た仲間） */
  groupRange: number;
  /** 出口から出たあと、外の大陸で立つ場所 */
  returnX: number;
  returnZ: number;
}

export const DUNGEON_ENTRANCES: Record<DungeonId, DungeonEntrance> = {
  d1: {
    name: "ゴブリンの洞窟",
    x: CAVE_ENTRANCE_X,
    z: CAVE_ENTRANCE_Z,
    enterRange: CAVE_ENTER_RANGE,
    groupRange: CAVE_GROUP_RANGE,
    returnX: CAVE_RETURN_X,
    returnZ: CAVE_RETURN_Z,
  },
  d2: {
    name: "湖底の遺跡",
    x: LAKE_FERRY_X,
    z: LAKE_FERRY_Z,
    enterRange: 5,
    groupRange: 15,
    returnX: LAKE_FERRY_X - 1,
    returnZ: LAKE_FERRY_Z - 4,
  },
};

/** 中の側（地図・立つ場所・出口・宝箱・敵） */
export interface DungeonLayout {
  map: DungeonMap;
  /** 入ったとき・倒れて復活するときに立つ場所と、そのまわりの散らばり（m） */
  start: { x: number; z: number; radius: number };
  /** 出口（ここに近づくと外に出られる） */
  exit: { x: number; z: number };
  /** 中ボスを倒すと出る宝箱と、帰り道の光 */
  chest: { x: number; z: number };
  bossExit: { x: number; z: number };
  camps: readonly EnemyCamp[];
  /** 宝箱の中身と、レシピ書（上から順に、まだ覚えていない1つを覚える） */
  chestLoot: readonly DropRule[];
  recipeBooks: readonly RecipeId[];
}

export const DUNGEON_LAYOUTS: Record<DungeonId, DungeonLayout> = {
  d1: {
    map: CAVE_MAP,
    start: { x: CAVE_START_X, z: CAVE_START_Z, radius: CAVE_START_RADIUS },
    exit: { x: CAVE_EXIT_X, z: CAVE_EXIT_Z },
    chest: { x: CAVE_CHEST_X, z: CAVE_CHEST_Z },
    bossExit: { x: CAVE_BOSS_EXIT_X, z: CAVE_BOSS_EXIT_Z },
    camps: CAVE_CAMPS,
    chestLoot: CAVE_CHEST_LOOT,
    recipeBooks: CAVE_RECIPE_BOOKS,
  },
  d2: {
    map: RUIN_MAP,
    start: RUIN_START,
    exit: RUIN_EXIT,
    chest: RUIN_CHEST,
    bossExit: RUIN_BOSS_EXIT,
    camps: RUIN_CAMPS,
    chestLoot: RUIN_CHEST_LOOT,
    recipeBooks: RUIN_RECIPE_BOOKS,
  },
};

/** 洞窟の番号から、どのダンジョンの部屋か（「d2-」で始まれば D2。何も付かなければ D1） */
export function dungeonOfCaveId(id: string | null | undefined): DungeonId {
  return id?.startsWith("d2-") ? "d2" : "d1";
}

/** そのダンジョンの、新しい洞窟の番号（uuid は server が作る） */
export function caveIdFor(dungeon: DungeonId, uuid: string): string {
  return dungeon === "d1" ? uuid : `${dungeon}-${uuid}`;
}
