// 鍛冶（生産）のレシピ・ミニゲームの成績・品質の決まり方（B5）。
// 品質を決めて作るのは server。client はリングの動きを見せて、叩いた成績を送るだけ

import { EQUIP_DEFS, type EquipId } from "./equipment.js";
import { EQUIP_MAX_QUALITY } from "./constants.js";
import type { ItemId } from "./items.js";
import type { CraftId, JobId } from "./save.js";
import { NEW_WEAPON_RECIPES, type NewWeaponId } from "./weapons.js";

/** レシピの種類 */
export type RecipeId =
  | "copper_sword"
  | "leather_armor"
  | "tusk_sword"
  | "hide_armor"
  | "horn_sword"
  | "bone_armor"
  | "guardian_staff"
  | "stone_armor"
  | "spore_sword"
  | "bark_armor"
  | "moss_hide_armor"
  | "lizard_armor"
  // 上位の武器（Z1）
  | NewWeaponId;

export interface RecipeDef {
  id: RecipeId;
  name: string;
  craft: CraftId;
  /** できあがる装備 */
  result: EquipId;
  /** 1個作るのに要る素材 */
  materials: ReadonlyArray<{ item: ItemId; count: number }>;
  /** ミニゲームでリングを叩く回数（3〜5） */
  rings: number;
  /** 1個作ったときの、生産の経験値のもと */
  exp: number;
  /** 作るのに要る生産レベル */
  minLevel: number;
  /** true なら最初から使える。false ならレシピ書を覚えるまで見えない */
  starter: boolean;
}

export const RECIPE_DEFS: Record<RecipeId, RecipeDef> = {
  // 刃は丘のゴブリンが落とす金属片、柄の飾りにハウンドの牙
  copper_sword: {
    id: "copper_sword", name: "青銅の剣", craft: "smithing", result: "copper_sword",
    materials: [{ item: "crude_iron", count: 2 }, { item: "beast_fang", count: 2 }],
    rings: 4, exp: 12, minLevel: 1, starter: true,
  },
  leather_armor: {
    id: "leather_armor", name: "旅人の革鎧", craft: "smithing", result: "leather_armor",
    materials: [{ item: "rabbit_fur", count: 8 }, { item: "slime_jelly", count: 2 }],
    rings: 3, exp: 10, minLevel: 1, starter: true,
  },
  // 風車の丘の素材で作る（B6）。キングボアの大牙を刃にした剣
  tusk_sword: {
    id: "tusk_sword", name: "王牙の剣", craft: "smithing", result: "tusk_sword",
    materials: [{ item: "boar_king_tusk", count: 1 }, { item: "crude_iron", count: 4 }, { item: "hard_hide", count: 1 }],
    rings: 5, exp: 25, minLevel: 3, starter: true,
  },
  hide_armor: {
    id: "hide_armor", name: "硬革の胸当て", craft: "smithing", result: "hide_armor",
    materials: [{ item: "hard_hide", count: 4 }, { item: "beast_fang", count: 2 }],
    rings: 4, exp: 18, minLevel: 2, starter: true,
  },
  // ゴブリンの洞窟（B7）。宝箱のレシピ書で覚えるまで使えない
  horn_sword: {
    id: "horn_sword", name: "鬼角の剣", craft: "smithing", result: "horn_sword",
    materials: [{ item: "chief_horn", count: 1 }, { item: "old_arrowhead", count: 3 }, { item: "crude_iron", count: 5 }],
    rings: 5, exp: 35, minLevel: 4, starter: false,
  },
  bone_armor: {
    id: "bone_armor", name: "呪骨の鎧", craft: "smithing", result: "bone_armor",
    materials: [{ item: "curse_bone", count: 3 }, { item: "hard_hide", count: 3 }, { item: "old_arrowhead", count: 2 }],
    rings: 4, exp: 30, minLevel: 4, starter: false,
  },
  // 湖底の遺跡（C6）。宝箱のレシピ書で覚えるまで使えない
  guardian_staff: {
    id: "guardian_staff", name: "蒼核の杖", craft: "smithing", result: "guardian_staff",
    materials: [{ item: "guardian_core", count: 1 }, { item: "water_essence", count: 3 }, { item: "ancient_stone", count: 2 }],
    rings: 5, exp: 45, minLevel: 4, starter: false,
  },
  stone_armor: {
    id: "stone_armor", name: "古代石の鎧", craft: "smithing", result: "stone_armor",
    materials: [{ item: "ancient_stone", count: 5 }, { item: "hard_hide", count: 3 }, { item: "catfish_whisker", count: 2 }],
    rings: 4, exp: 40, minLevel: 4, starter: false,
  },
  // 古樹の根の迷宮（C8）。宝箱のレシピ書で覚えるまで使えない
  spore_sword: {
    id: "spore_sword", name: "深緑の剣", craft: "smithing", result: "spore_sword",
    materials: [{ item: "king_spore", count: 1 }, { item: "poison_spore", count: 3 }, { item: "iron_ore", count: 4 }],
    rings: 5, exp: 55, minLevel: 5, starter: false,
  },
  bark_armor: {
    id: "bark_armor", name: "古樹皮の鎧", craft: "smithing", result: "bark_armor",
    materials: [{ item: "treant_bark", count: 4 }, { item: "wolf_pelt", count: 3 }, { item: "herb", count: 2 }],
    rings: 4, exp: 50, minLevel: 5, starter: false,
  },
  // 守護神の戦いの場（D4）。宝箱のレシピ書で覚えるまで使えない。ボスの特性（拘束・毒に強い苔皮、古樹の枝の角）が宿る素材で作る
  moss_hide_armor: {
    id: "moss_hide_armor", name: "守護神の苔皮鎧", craft: "smithing", result: "moss_hide_armor",
    materials: [{ item: "guardian_moss_hide", count: 2 }, { item: "guardian_horn", count: 1 }, { item: "sanctuary_flower", count: 1 }, { item: "silver_ore", count: 3 }],
    rings: 5, exp: 80, minLevel: 6, starter: false,
  },
  // 霧の渓谷（I2）。ミストドラゴンのレシピ書（確率）で覚える
  lizard_armor: {
    id: "lizard_armor", name: "岩蜥蜴の鱗鎧", craft: "smithing", result: "lizard_armor",
    materials: [{ item: "lizard_scale", count: 5 }, { item: "harpy_feather", count: 3 }, { item: "silver_ore", count: 2 }],
    rings: 5, exp: 68, minLevel: 6, starter: false,
  },
  // 剣士以外の上位の武器と、6職業の守護角の武器（Z1。weapons.ts）
  ...NEW_WEAPON_RECIPES,
};

export const RECIPE_IDS = Object.keys(RECIPE_DEFS) as RecipeId[];

export function isRecipeId(v: unknown): v is RecipeId {
  return typeof v === "string" && Object.hasOwn(RECIPE_DEFS, v);
}

/** その職業が使える装備ができるレシピか（防具は誰でも）。鍛冶屋の一覧とレシピ書の選び方で、自分の職業のものを先にする */
export function isRecipeForJob(id: RecipeId, job: JobId): boolean {
  const owner = EQUIP_DEFS[RECIPE_DEFS[id].result].job;
  return owner === null || owner === job;
}

/** そのレシピが使える（見える）か。最初から使えるもの、またはレシピ書を覚えたもの */
export function isRecipeKnown(
  id: string,
  learned: readonly string[],
  defs: Readonly<Record<string, RecipeDef>> = RECIPE_DEFS,
): boolean {
  const def = Object.hasOwn(defs, id) ? defs[id] : undefined;
  return !!def && (def.starter || learned.includes(id));
}

// ---- ミニゲームの数値 ----

/** 一度に作れる最大の数（まとめて作る） */
export const CRAFT_MAX_BATCH = 10;
/** リングを叩く回数の範囲 */
export const CRAFT_RINGS_MIN = 3;
export const CRAFT_RINGS_MAX = 5;
/** リングが縮みきるまでの時間（秒）。目印に重なるのは CRAFT_RING_TARGET_SEC の瞬間 */
export const CRAFT_RING_SEC = 1.6;
export const CRAFT_RING_TARGET_SEC = 1.15;
/** 目印との時間のずれが、これ以内なら満点（秒） */
export const CRAFT_PERFECT_SEC = 0.04;
/** 目印との時間のずれが、これ以上なら 0 点（秒）。そのあいだは直線で下がる */
export const CRAFT_WINDOW_SEC = 0.4;
/** 始まってから最初のリングが出るまで、リングとリングのあいだの時間（秒） */
export const CRAFT_READY_SEC = 0.8;
export const CRAFT_GAP_SEC = 0.5;
/** 1回の成績の満点 */
export const CRAFT_SCORE_MAX = 100;
/** 始めてからこの時間（秒）が過ぎたら、成績は受け付けない */
export const CRAFT_SESSION_MAX_SEC = 60;
/** 通信のゆれを許す時間（秒）。これだけ早く届いても受け付ける */
export const CRAFT_TIME_SLACK_SEC = 0.15;

/**
 * リングを叩いた時刻（リングが出てからの秒）の点数（整数 0〜CRAFT_SCORE_MAX）。
 * 叩かなかったとき（null）は 0 点
 */
export function ringScore(hitSec: number | null): number {
  if (hitSec === null || !Number.isFinite(hitSec)) return 0;
  const err = Math.abs(hitSec - CRAFT_RING_TARGET_SEC);
  if (err <= CRAFT_PERFECT_SEC) return CRAFT_SCORE_MAX;
  if (err >= CRAFT_WINDOW_SEC) return 0;
  return Math.round(CRAFT_SCORE_MAX * (1 - (err - CRAFT_PERFECT_SEC) / (CRAFT_WINDOW_SEC - CRAFT_PERFECT_SEC)));
}

/** その点数を出せる、いちばん早い叩く時刻（秒）。0 点は叩いた瞬間でもよい */
export function earliestHitSec(score: number): number {
  if (score <= 0) return 0;
  const err = CRAFT_PERFECT_SEC + (CRAFT_WINDOW_SEC - CRAFT_PERFECT_SEC) * (1 - score / CRAFT_SCORE_MAX);
  return CRAFT_RING_TARGET_SEC - err;
}

/** 成績が形として正しいか（回数が合い、どれも 0〜満点の整数） */
export function validScores(scores: unknown, rings: number): scores is number[] {
  return (
    Array.isArray(scores) &&
    scores.length === rings &&
    scores.every((s) => typeof s === "number" && Number.isInteger(s) && s >= 0 && s <= CRAFT_SCORE_MAX)
  );
}

/** この成績を出すのに、始めてからかかるはずの最短の時間（秒。通信のゆれは引いてある） */
export function minCraftSec(scores: readonly number[]): number {
  const hits = scores.reduce((sum, s) => sum + earliestHitSec(s), 0);
  return Math.max(0, CRAFT_READY_SEC + hits + (scores.length - 1) * CRAFT_GAP_SEC - CRAFT_TIME_SLACK_SEC);
}

// ---- 品質 ----

/** 平均点がこれ以上なら、★1〜5（添字 0〜4）になる */
export const CRAFT_QUALITY_MIN_AVG: readonly number[] = [0, 45, 62, 78, 90];
/** 生産レベルがこれ以上なら、★1〜5（添字 0〜4）まで作れる（品質の上限） */
export const CRAFT_QUALITY_CAP_LEVEL: readonly number[] = [1, 3, 6, 10, 14];
/** 経験値は、品質が★1つ上がるごとにこの割合だけ増える */
export const CRAFT_EXP_QUALITY_RATE = 0.2;

/** 成績の平均点 */
export function averageScore(scores: readonly number[]): number {
  return scores.length === 0 ? 0 : scores.reduce((a, b) => a + b, 0) / scores.length;
}

/** 成績だけで決まる品質（★1〜5。上限は考えない） */
export function rawQuality(scores: readonly number[]): number {
  const avg = averageScore(scores);
  let q = 1;
  for (let i = 1; i < CRAFT_QUALITY_MIN_AVG.length; i++) if (avg >= CRAFT_QUALITY_MIN_AVG[i]!) q = i + 1;
  return Math.min(EQUIP_MAX_QUALITY, q);
}

/** 生産レベルで決まる、作れる品質の上限 */
export function qualityCap(level: number): number {
  let cap = 1;
  for (let i = 1; i < CRAFT_QUALITY_CAP_LEVEL.length; i++) if (level >= CRAFT_QUALITY_CAP_LEVEL[i]!) cap = i + 1;
  return Math.min(EQUIP_MAX_QUALITY, cap);
}

/** 成績と生産レベルから品質を決める。上限で下げたときは capped が true */
export function craftQuality(scores: readonly number[], level: number): { quality: number; raw: number; capped: boolean } {
  const raw = rawQuality(scores);
  const cap = qualityCap(level);
  return { quality: Math.min(raw, cap), raw, capped: raw > cap };
}

/** count 個ぶんの素材（1回のミニゲームでまとめて作る。素材は個数に比例して減る） */
export function craftMaterials(def: { materials: RecipeDef["materials"] }, count: number): Array<{ item: ItemId; count: number }> {
  return def.materials.map((m) => ({ item: m.item, count: m.count * count }));
}

/** 作って得る生産の経験値 */
export function craftExp(def: { exp: number }, count: number, quality: number): number {
  return Math.round(def.exp * count * (1 + (quality - 1) * CRAFT_EXP_QUALITY_RATE));
}

// ---- やりとりの結果 ----

export type CraftFailReason =
  | "dead"
  | "far"
  | "unknown_recipe"
  | "locked"
  | "level"
  | "bad_count"
  | "no_material"
  | "bag_full"
  | "no_session"
  | "expired"
  | "bad_scores"
  | "too_fast";

/** 作り始めの結果。ok のとき、リングを rings 回叩く */
export type CraftStartOutcome = { ok: true; recipe: RecipeId; count: number; rings: number } | { ok: false; reason: CraftFailReason };

/** 作り終わりの結果 */
export type CraftFinishOutcome =
  | {
      ok: true;
      recipe: RecipeId;
      count: number;
      quality: number;
      /** 成績だけなら届いていた品質（上限で下がったとき quality より大きい） */
      raw: number;
      capped: boolean;
      exp: number;
      level: number;
      levelUps: number;
    }
  | { ok: false; reason: CraftFailReason };
