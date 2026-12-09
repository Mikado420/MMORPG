// お金（ゴールド）と店（C4）。値段・品ぞろえはここで決める。売り買いの計算と判定は server

import { ENHANCE_RANGE_SLACK } from "./equipment.js";
import type { BaseItemId, ItemId } from "./items.js";
import { DISH_ITEM_IDS, parseDishItem, type DishId, type DishItemId } from "./dish.js";
import { RECIPE_BOOK_IDS, RECIPE_BOOK_PRICES, type RecipeBookId } from "./recipeBooks.js";
import { POTION_HIGH_ITEM_IDS, parsePotionItem, type PotionItemId } from "./potion.js";
import { nearestPoi } from "./poi.js";
import { FOREST_NPCS } from "./forest.js";
import { LAKE_NPCS } from "./lake.js";
import { NPCS, NPC_CONFIG, PLAZA_X, PLAZA_Z, npcSpot, type NpcDef } from "./town.js";
import { enemyExp } from "./enemyDefs.js";
import type { EnemyKind } from "./enemyDefs.js";

/** 持てるゴールドの上限 */
export const MAX_GOLD = 999_999;

/** 敵を倒したときのゴールド＝経験値 × この値（切り上げ。経験値が 0 の敵は 0） */
export const ENEMY_GOLD_PER_EXP = 0.6;

export function enemyGold(kind: EnemyKind, level: number): number {
  const exp = enemyExp(kind, level);
  return exp > 0 ? Math.max(1, Math.ceil(exp * ENEMY_GOLD_PER_EXP)) : 0;
}

/** 1回の売り買いで頼める最大の個数 */
export const SHOP_MAX_COUNT = 99;

/** 店で売る（店が買い取る）ときの1個の値段 */
const BASE_SELL_PRICES: Record<Exclude<BaseItemId, RecipeBookId>, number> = {
  slime_jelly: 4,
  rabbit_fur: 6,
  beast_meat: 8,
  beast_fang: 12,
  boar_meat: 12,
  hard_hide: 14,
  crude_iron: 16,
  boar_king_tusk: 70,
  old_arrowhead: 10,
  curse_bone: 20,
  chief_horn: 100,
  frog_leg: 10,
  catfish_whisker: 24,
  water_essence: 28,
  ancient_stone: 22,
  guardian_core: 120,
  wolf_pelt: 18,
  poison_spore: 22,
  treant_bark: 40,
  king_spore: 140,
  eagle_feather: 30,
  lizard_scale: 34,
  silver_ore: 45,
  harpy_feather: 32,
  crystal_shard: 48,
  mist_feather: 220,
  moss_core: 160,
  guardian_horn: 400,
  guardian_moss_hide: 260,
  sanctuary_flower: 180,
  herb: 6,
  glow_moss: 12,
  orchard_fruit: 5,
  tide_shell: 6,
  iron_ore: 15,
  rock_salt: 8,
  fish_small: 5,
  fish_big: 22,
  potion: 15,
  antidote: 12,
  mp_potion: 20,
  hi_potion: 45,
  hi_mp_potion: 60,
  panacea: 50,
  old_gold_coin: 100, // 強化のお金の足しになる（I5）
  ghost_cloth: 26,
  old_straw: 14,
  cursed_cloth: 24,
  fairy_dust: 36,
  old_bone: 30,
  rusty_sword: 40,
};

/** 料理を売るときの、★1のときの値段。★が1つ増えるごとに半分ずつ上がる */
const DISH_SELL_BASE: Record<DishId, number> = { meat_skewer: 20, fish_soup: 22, boar_stew: 34, shell_porridge: 48, wind_salad: 42, frog_fritter: 30, apple_tart: 36, moss_soup: 40, trout_meuniere: 38 };

export const SELL_PRICES: Record<ItemId, number> = {
  ...BASE_SELL_PRICES,
  // レシピ書は持ち物に入らないので売れない
  ...(Object.fromEntries(RECIPE_BOOK_IDS.map((id) => [id, 0])) as Record<RecipeBookId, number>),
  ...(Object.fromEntries(
    DISH_ITEM_IDS.map((id) => {
      const d = parseDishItem(id)!;
      return [id, Math.round(DISH_SELL_BASE[d.dish] * (1 + (d.quality - 1) * 0.5))];
    }),
  ) as Record<DishItemId, number>),
  // 調合した薬は★が1つ増えるごとに半分ずつ高く売れる（★1は店の薬と同じ値段）
  ...(Object.fromEntries(
    POTION_HIGH_ITEM_IDS.map((id) => {
      const p = parsePotionItem(id)!;
      return [id, Math.round(BASE_SELL_PRICES[p.potion] * (1 + (p.quality - 1) * 0.5))];
    }),
  ) as Record<PotionItemId, number>),
};

export type ShopId = "market" | "rest" | "tackle" | "herbalist";

export interface ShopDef {
  id: ShopId;
  name: string;
  /** 売っているもの（個数の上限はない）と、1個の値段 */
  stock: ReadonlyArray<{ item: ItemId; price: number }>;
}

const bookStock = (item: RecipeBookId) => ({ item, price: RECIPE_BOOK_PRICES[item] });

export const SHOPS: Record<ShopId, ShopDef> = {
  market: { id: "market", name: "王都の市場", stock: [{ item: "potion", price: 30 }] },
  rest: { id: "rest", name: "旅人の休憩所の行商人", stock: [{ item: "potion", price: 40 }] },
  tackle: { id: "tackle", name: "湖畔の村の釣り具屋", stock: [{ item: "potion", price: 35 }, bookStock("book_trout_meuniere")] },
  herbalist: { id: "herbalist", name: "森の村の薬草屋", stock: [
      { item: "antidote", price: 25 },
      { item: "potion", price: 35 },
      bookStock("book_moss_soup"),
      bookStock("book_hi_mp_potion"),
      bookStock("book_panacea"),
    ],
  },
};

/** 店の人がいる店と、その人の役割（王都の市場は商人、湖畔の村は釣り具屋、森の村は薬草屋） */
const SHOP_KEEPERS: Partial<Record<ShopId, { role: NpcDef["role"]; list: readonly NpcDef[] }>> = {
  market: { role: "merchant", list: NPCS },
  tackle: { role: "fisher", list: LAKE_NPCS },
  herbalist: { role: "herbalist", list: FOREST_NPCS },
};

/** 店に話しかけられる距離（m） */
export const SHOP_RANGE = NPC_CONFIG.talkRange + ENHANCE_RANGE_SLACK;

/** 店の位置。店の人がいる店はその NPC のいる場所、休憩所は見どころの場所 */
export function shopSpot(id: ShopId): { x: number; z: number } {
  const keeper = SHOP_KEEPERS[id];
  if (keeper) {
    const npc = keeper.list.find((n) => n.role === keeper.role);
    return npc ? npcSpot(npc) : { x: PLAZA_X, z: PLAZA_Z };
  }
  const p = nearestPoi(0, 0, Infinity, (q) => q.look === "rest");
  return p ? { x: p.x, z: p.z } : { x: 0, z: 0 };
}

/** (x, z) から話しかけられる店（なければ null） */
export function shopAt(x: number, z: number): ShopDef | null {
  for (const id of Object.keys(SHOPS) as ShopId[]) {
    const s = shopSpot(id);
    if (Math.hypot(s.x - x, s.z - z) <= SHOP_RANGE) return SHOPS[id];
  }
  return null;
}

export function isShopId(v: unknown): v is ShopId {
  return typeof v === "string" && Object.hasOwn(SHOPS, v);
}

/** 売り買いの個数として正しいか（1 以上の整数で、上限以内） */
export function isShopCount(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= SHOP_MAX_COUNT;
}

/** その店でそのアイテムを買う値段（売っていなければ null） */
export function buyPrice(shop: ShopDef, item: ItemId): number | null {
  return shop.stock.find((s) => s.item === item)?.price ?? null;
}

/** 売り買いできなかった理由 */
export type ShopFailReason = "dead" | "far" | "unknown_item" | "bad_count" | "not_sold" | "no_gold" | "no_item" | "full" | "known";

/** 売り買いの結果（頼んだ人にだけ届く。ゴールド・持ち物は別のメッセージで変わる） */
export type ShopOutcome =
  | { ok: true; action: "buy" | "sell"; item: ItemId; count: number; gold: number }
  | { ok: false; reason: ShopFailReason };

/** 素材の売値がこれ以上なら「高く売れる」とみなす（使い道の確認用。I5） */
export const ITEM_SELL_HIGH = 40;
