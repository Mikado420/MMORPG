// ダンジョン（入った人たちだけの部屋）の一覧（C6・C8）：D1 ゴブリンの洞窟・D2 湖底の遺跡・D3 古樹の根の迷宮・D4 守護神の戦いの場。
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
  CAVE_MAX_PLAYERS,
  CAVE_ENTRANCE_X,
  CAVE_ENTRANCE_Z,
  CAVE_GROUP_RANGE,
  CAVE_RECIPE_BOOKS,
  CAVE_RETURN_X,
  CAVE_RETURN_Z,
} from "./cave.js";
import {
  PLAINS_CAVE_BACK_EXIT,
  PLAINS_CAVE_CAMPS,
  PLAINS_CAVE_CHEST,
  PLAINS_CAVE_CHEST_LOOT,
  PLAINS_CAVE_EXIT,
  PLAINS_CAVE_MAP,
  PLAINS_CAVE_RETURN_X,
  PLAINS_CAVE_RETURN_Z,
  PLAINS_CAVE_START,
  PLAINS_CAVE_X,
  PLAINS_CAVE_Z,
} from "./plainsCave.js";
import type { RecipeId } from "./craft.js";
import type { DropRule } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";
import { LAKE_FERRY_X, LAKE_FERRY_Z } from "./lake.js";
import {
  ROOT_BOSS_EXIT,
  ROOT_CAMPS,
  ROOT_CHEST,
  ROOT_CHEST_LOOT,
  ROOT_ENTRANCE_X,
  ROOT_ENTRANCE_Z,
  ROOT_EXIT,
  ROOT_MAP,
  ROOT_RECIPE_BOOKS,
  ROOT_RETURN_X,
  ROOT_RETURN_Z,
  ROOT_START,
} from "./rootMap.js";
import {
  ALTAR_X,
  ALTAR_Z,
  GUARDIAN_BOSS_EXIT,
  GUARDIAN_CAMPS,
  GUARDIAN_CHEST,
  GUARDIAN_CHEST_LOOT,
  GUARDIAN_EXIT,
  GUARDIAN_MAP,
  GUARDIAN_MAX_PLAYERS,
  GUARDIAN_RECIPE_BOOKS,
  GUARDIAN_START,
} from "./guardian.js";
import { RUIN_BOSS_EXIT, RUIN_CAMPS, RUIN_CHEST, RUIN_CHEST_LOOT, RUIN_EXIT, RUIN_MAP, RUIN_RECIPE_BOOKS, RUIN_START } from "./ruinMap.js";

/** ボスのいるダンジョン（d4 は大ボス「大樹の守護神」の戦いの場。聖域の祭壇から入る） */
export type BossDungeonId = "d1" | "d2" | "d3" | "d4";

/** ダンジョンの種類（d5 は草原の小さな洞穴。ボスはいない） */
export type DungeonId = BossDungeonId | "d5";

/** ボスのいるダンジョン（決まった並び順。倒した記録に使う） */
export const DUNGEON_IDS: readonly BossDungeonId[] = ["d1", "d2", "d3", "d4"];

/** 入れるすべてのダンジョン（決まった並び順） */
export const ALL_DUNGEON_IDS: readonly DungeonId[] = [...DUNGEON_IDS, "d5"];

/** 中ボスがいるダンジョン（聖域の結界は、この3体を倒した記録で通れる） */
export const MIDBOSS_DUNGEONS: readonly BossDungeonId[] = ["d1", "d2", "d3"];

/** そのダンジョンに一緒に入れる人数（守護神の戦いの場は6人まで） */
export function dungeonMaxPlayers(dungeon: DungeonId): number {
  return dungeon === "d4" ? GUARDIAN_MAX_PLAYERS : CAVE_MAX_PLAYERS;
}

export function isDungeonId(v: unknown): v is DungeonId {
  return typeof v === "string" && (ALL_DUNGEON_IDS as readonly string[]).includes(v);
}

/** ダンジョンごとの中ボスの名前（倒した記録の表示に使う） */
export const DUNGEON_BOSS_NAMES: Record<BossDungeonId, string> = {
  d1: "ゴブリンロード",
  d2: "遺跡の番人",
  d3: "マッシドキング",
  d4: "大樹の守護神",
};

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
  d5: {
    name: "草原の小さな洞穴",
    x: PLAINS_CAVE_X,
    z: PLAINS_CAVE_Z,
    enterRange: 5,
    groupRange: 15,
    returnX: PLAINS_CAVE_RETURN_X,
    returnZ: PLAINS_CAVE_RETURN_Z,
  },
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
  d3: {
    name: "古樹の根の迷宮",
    x: ROOT_ENTRANCE_X,
    z: ROOT_ENTRANCE_Z,
    enterRange: 6,
    groupRange: 15,
    returnX: ROOT_RETURN_X,
    returnZ: ROOT_RETURN_Z,
  },
  d4: {
    name: "守護神の祭壇",
    x: ALTAR_X,
    z: ALTAR_Z,
    enterRange: 6,
    groupRange: 18,
    returnX: ALTAR_X,
    returnZ: ALTAR_Z - 6,
  },
};

/** 中の側（地図・立つ場所・出口・宝箱・敵） */
export interface DungeonLayout {
  /** どのダンジョンか（中ボスを倒した記録に使う） */
  id: DungeonId;
  /** ボスがいるか（いないダンジョンは、入ったときから宝箱を開けられ、倒した記録は付かない） */
  boss: boolean;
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
  d5: {
    id: "d5",
    boss: false,
    map: PLAINS_CAVE_MAP,
    start: PLAINS_CAVE_START,
    exit: PLAINS_CAVE_EXIT,
    chest: PLAINS_CAVE_CHEST,
    bossExit: PLAINS_CAVE_BACK_EXIT,
    camps: PLAINS_CAVE_CAMPS,
    chestLoot: PLAINS_CAVE_CHEST_LOOT,
    recipeBooks: [],
  },
  d1: {
    id: "d1",
    boss: true,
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
    id: "d2",
    boss: true,
    map: RUIN_MAP,
    start: RUIN_START,
    exit: RUIN_EXIT,
    chest: RUIN_CHEST,
    bossExit: RUIN_BOSS_EXIT,
    camps: RUIN_CAMPS,
    chestLoot: RUIN_CHEST_LOOT,
    recipeBooks: RUIN_RECIPE_BOOKS,
  },
  d3: {
    id: "d3",
    boss: true,
    map: ROOT_MAP,
    start: ROOT_START,
    exit: ROOT_EXIT,
    chest: ROOT_CHEST,
    bossExit: ROOT_BOSS_EXIT,
    camps: ROOT_CAMPS,
    chestLoot: ROOT_CHEST_LOOT,
    recipeBooks: ROOT_RECIPE_BOOKS,
  },
  d4: {
    id: "d4",
    boss: true,
    map: GUARDIAN_MAP,
    start: GUARDIAN_START,
    exit: GUARDIAN_EXIT,
    chest: GUARDIAN_CHEST,
    bossExit: GUARDIAN_BOSS_EXIT,
    camps: GUARDIAN_CAMPS,
    chestLoot: GUARDIAN_CHEST_LOOT,
    recipeBooks: GUARDIAN_RECIPE_BOOKS,
  },
};

/** 洞窟の番号から、どのダンジョンの部屋か（「d2-」で始まれば D2、「d3-」なら D3、「d4-」なら D4、「d5-」なら D5。何も付かなければ D1） */
export function dungeonOfCaveId(id: string | null | undefined): DungeonId {
  const head = id?.slice(0, 3);
  return ALL_DUNGEON_IDS.find((d) => d !== "d1" && head === `${d}-`) ?? "d1";
}

/** そのダンジョンの、新しい洞窟の番号（uuid は server が作る） */
export function caveIdFor(dungeon: DungeonId, uuid: string): string {
  return dungeon === "d1" ? uuid : `${dungeon}-${uuid}`;
}
