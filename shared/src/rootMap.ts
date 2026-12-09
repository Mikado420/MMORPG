// D3 古樹の根の迷宮の地図（C8）。古樹の根元の入口から、根のあいだの入り組んだ道を北へ進む。
// 洞窟（caveMap.ts）と同じく、広間（円）と通路（帯）でできていて、外の大陸とは別の座標（m。x：東、z：北）。床の高さは 0。
// 道は何度も分かれ、行き止まりや、ぐるりと回って元の所へ戻る道もある。入れる場所の判定は client の予測と server で同じ式を使う

import type { CaveCorridor, CaveHall, DungeonMap } from "./caveMap.js";
import type { RecipeId } from "./craft.js";
import type { DropRule } from "./enemyDefs.js";
import type { EnemyCamp } from "./enemySpawns.js";
import { colToWorld, rowToWorld } from "./terrain.js";
import { weaponBooks } from "./weapons.js";

/** 古樹の幹の中心（地形図のマス 440, 118。遠くから見える目印の古樹と同じ場所） */
export const ANCIENT_TREE_X = colToWorld(440);
export const ANCIENT_TREE_Z = rowToWorld(118);

/** 根の迷宮の入口：古樹の根元の南東（森の村からの道が着く側）。外の大陸の座標（m） */
export const ROOT_ENTRANCE_X = ANCIENT_TREE_X + 12;
export const ROOT_ENTRANCE_Z = ANCIENT_TREE_Z - 17;
/** 迷宮から出てきたときに立つ場所（入口の前） */
export const ROOT_RETURN_X = ANCIENT_TREE_X + 16;
export const ROOT_RETURN_Z = ANCIENT_TREE_Z - 23;

/**
 * 広間：入口の間 → 分かれ道 → 西と東に分かれ、中ほどの分かれ道で合う → 西奥・東奥に分かれ、
 * 迷いの小部屋で合う → マッシドキングの間（最奥）。ところどころに行き止まりがある
 */
export const ROOT_HALLS: readonly CaveHall[] = [
  { x: 0, z: 0, r: 8 }, // 0 入口の間
  { x: 0, z: 26, r: 5 }, // 1 最初の分かれ道
  { x: -22, z: 32, r: 5 }, // 2 西の小部屋
  { x: 20, z: 40, r: 7 }, // 3 東の茸の間
  { x: -20, z: 54, r: 6.5 }, // 4 西のトレントの間
  { x: 30, z: 68, r: 4.5 }, // 5 東の行き止まり
  { x: 0, z: 70, r: 5.5 }, // 6 中ほどの分かれ道
  { x: -26, z: 88, r: 7.5 }, // 7 西奥の間
  { x: -48, z: 98, r: 4.5 }, // 8 西の行き止まり
  { x: 16, z: 96, r: 8 }, // 9 東奥の間
  { x: -6, z: 114, r: 5 }, // 10 迷いの小部屋
  { x: 0, z: 140, r: 15 }, // 11 マッシドキングの間
];

/** 広間 a と b を結ぶ通路（両端は、それぞれの広間の壁から少し内側） */
function link(a: number, b: number, halfWidth: number): CaveCorridor {
  const ha = ROOT_HALLS[a]!;
  const hb = ROOT_HALLS[b]!;
  const len = Math.hypot(hb.x - ha.x, hb.z - ha.z);
  const [dx, dz] = [(hb.x - ha.x) / len, (hb.z - ha.z) / len];
  const ra = ha.r - 1.5;
  const rb = hb.r - 1.5;
  return { ax: ha.x + dx * ra, az: ha.z + dz * ra, bx: hb.x - dx * rb, bz: hb.z - dz * rb, halfWidth };
}

export const ROOT_CORRIDORS: readonly CaveCorridor[] = [
  link(0, 1, 2.2), // 入口の間 → 分かれ道
  link(1, 2, 1.9), // 分かれ道 → 西の小部屋
  link(1, 3, 1.9), // 分かれ道 → 東の茸の間
  link(2, 4, 1.8), // 西の小部屋 → 西のトレントの間
  link(4, 6, 1.8), // 西のトレントの間 → 中ほどの分かれ道
  link(3, 6, 1.8), // 東の茸の間 → 中ほどの分かれ道
  link(3, 5, 1.7), // 東の茸の間 → 東の行き止まり
  link(6, 7, 1.8), // 中ほどの分かれ道 → 西奥の間
  link(6, 9, 1.8), // 中ほどの分かれ道 → 東奥の間
  link(7, 8, 1.7), // 西奥の間 → 西の行き止まり
  link(7, 10, 1.8), // 西奥の間 → 迷いの小部屋
  link(9, 10, 1.8), // 東奥の間 → 迷いの小部屋
  link(10, 11, 2.2), // 迷いの小部屋 → マッシドキングの間
];

export const ROOT_MAP: DungeonMap = { halls: ROOT_HALLS, corridors: ROOT_CORRIDORS };

/** 入ったとき・倒れて復活するときに立つ場所（入口の間）と、そのまわりの散らばり（m） */
export const ROOT_START = { x: 0, z: 1, radius: 2.5 } as const;
/** 出口（入口の間の南の端。外の光が差しこむ根の隙間） */
export const ROOT_EXIT = { x: 0, z: -5 } as const;
/** マッシドキングの間の宝箱と、王を倒すと開く帰り道の光 */
export const ROOT_CHEST = { x: 0, z: 151 } as const;
export const ROOT_BOSS_EXIT = { x: 8, z: 149 } as const;

/**
 * 迷宮の敵（広間ごと。group が同じ敵は、1体が気づくと広間の全員が来る）。レベルは奥ほど高い。
 * マッシドとトレントは古樹の森と同じ種類
 */
export const ROOT_CAMPS: readonly EnemyCamp[] = [
  // 西の小部屋・東の茸の間：マッシドの群れ
  { kind: "poison_shroom", level: 23, x: -22, z: 33, count: 2, spread: 2.5, facing: Math.PI, group: 1 },
  { kind: "poison_shroom", level: 23, x: 20, z: 41, count: 3, spread: 3, facing: Math.PI, group: 2 },
  // 西のトレントの間：トレント
  { kind: "treant", level: 24, x: -20, z: 55, count: 1, spread: 0, facing: Math.PI, group: 3 },
  // 東の行き止まり：マッシド
  { kind: "poison_shroom", level: 24, x: 30, z: 68, count: 2, spread: 2, facing: Math.PI, group: 4 },
  // 西奥の間：トレントとマッシド
  { kind: "treant", level: 25, x: -26, z: 90, count: 1, spread: 0, facing: Math.PI, group: 5 },
  { kind: "poison_shroom", level: 25, x: -27, z: 85, count: 2, spread: 2.5, facing: Math.PI, group: 5 },
  // 東奥の間：トレント2体
  { kind: "treant", level: 26, x: 16, z: 97, count: 2, spread: 3.5, facing: Math.PI, group: 6 },
  // 迷いの小部屋：マッシド
  { kind: "poison_shroom", level: 26, x: -6, z: 115, count: 2, spread: 2, facing: Math.PI, group: 7 },
  // マッシドキングの間：マッシドキング
  { kind: "mushroom_king", level: 29, x: 0, z: 142, count: 1, spread: 0, facing: Math.PI, group: 8 },
];

/** 宝箱の中身（開けた人それぞれに入る） */
export const ROOT_CHEST_LOOT: readonly DropRule[] = [
  { item: "king_spore", chance: 1, min: 1, max: 1 },
  { item: "treant_bark", chance: 1, min: 2, max: 3 },
  { item: "poison_spore", chance: 1, min: 2, max: 4 },
  { item: "antidote", chance: 1, min: 2, max: 2 },
];

/** 宝箱のレシピ書（上から順に、まだ覚えていない1つを覚える） */
export const ROOT_RECIPE_BOOKS: readonly RecipeId[] = ["spore_sword", "bark_armor", ...weaponBooks("spore")];
