// アイテム（素材）の種類と、地面に落ちたアイテムを拾う決まり。入手を決めるのは server

import { DISH_ITEM_IDS, dishItemName, parseDishItem, type DishItemId } from "./dish.js";
import { RECIPE_BOOK_IDS, recipeBookName, type RecipeBookId } from "./recipeBooks.js";
import { POTION_HIGH_ITEM_IDS, parsePotionItem, potionItemName, type PotionItemId } from "./potion.js";

/** 素材・消耗品の種類（料理は dish.ts。品質ごとに別のアイテム） */
export type BaseItemId =
  | "slime_jelly"
  | "rabbit_fur"
  | "beast_meat"
  | "beast_fang"
  | "boar_meat"
  | "hard_hide"
  | "crude_iron"
  | "boar_king_tusk"
  | "old_arrowhead"
  | "curse_bone"
  | "chief_horn"
  // 鏡の湖（C5）
  | "frog_leg"
  | "catfish_whisker"
  | "water_essence"
  // D2 湖底の遺跡（C6）
  | "ancient_stone"
  | "guardian_core"
  // 古樹の森（C7）
  | "wolf_pelt"
  | "poison_spore"
  | "treant_bark"
  // D3 古樹の根の迷宮（C8）
  | "king_spore"
  // 霧の渓谷（D2）
  | "eagle_feather"
  | "lizard_scale"
  | "silver_ore"
  | "harpy_feather"
  | "crystal_shard"
  | "mist_feather"
  // 守護神の聖域（D3）
  | "moss_core"
  // 大ボス「大樹の守護神」（D4）
  | "guardian_horn"
  | "guardian_moss_hide"
  | "sanctuary_flower"
  // 採取・採掘・釣り（C4）
  | "herb"
  | "glow_moss"
  | "orchard_fruit"
  | "tide_shell"
  | "iron_ore"
  | "rock_salt"
  | "fish_small"
  | "fish_big"
  | "potion"
  | "antidote"
  // 調合でも作る薬（E8）。★1は店の薬と同じ id、★2以上は potion.ts の PotionItemId
  | "mp_potion"
  | "hi_potion"
  | "hi_mp_potion"
  | "panacea"
  // 店で売るレシピ書（買うとすぐ覚える。持ち物には入らない。I3）
  | RecipeBookId
  // 夜の敵（E6）
  | "old_gold_coin"
  | "ghost_cloth"
  | "old_straw"
  | "cursed_cloth"
  | "fairy_dust"
  | "old_bone"
  | "rusty_sword";

/** アイテムの種類 */
export type ItemId = BaseItemId | DishItemId | PotionItemId;

const BASE_ITEM_NAMES: Record<BaseItemId, string> = {
  slime_jelly: "スライムゼリー",
  rabbit_fur: "ラビットファー",
  beast_meat: "ワイルドミート",
  // 風車の丘（B6）
  beast_fang: "ビーストファング",
  boar_meat: "ボアミート",
  hard_hide: "ハードレザー",
  crude_iron: "スクラップアイアン",
  boar_king_tusk: "キングボアの大牙",
  // ゴブリンの洞窟（B7）
  old_arrowhead: "錆びたアローヘッド",
  curse_bone: "カースボーン",
  chief_horn: "ゴブリンロードの角飾り",
  // 鏡の湖（C5）
  frog_leg: "フロッグレッグ",
  catfish_whisker: "アギトのヒゲ",
  water_essence: "アクアエッセンス",
  // D2 湖底の遺跡（C6）
  ancient_stone: "エンシェントストーン",
  guardian_core: "ガーディアンコア",
  // 古樹の森（C7）
  wolf_pelt: "ウルフペルト",
  poison_spore: "ポイズンスポア",
  treant_bark: "エルダーバーク",
  // D3 古樹の根の迷宮（C8）
  king_spore: "キングスポア",
  // 霧の渓谷（D2）
  eagle_feather: "ミストフライの翼膜",
  lizard_scale: "リザードスケイル",
  silver_ore: "銀鉱石",
  harpy_feather: "ミストエッセンス",
  crystal_shard: "マナクリスタルの欠片",
  mist_feather: "ミストドラゴンの竜鱗",
  // 守護神の聖域（D3）
  moss_core: "モスコア",
  // 大ボス「大樹の守護神」（D4）。ボスの特性が宿る素材
  guardian_horn: "守護神の角",
  guardian_moss_hide: "守護神の苔皮",
  sanctuary_flower: "聖域の花",
  // 採取・採掘・釣り（C4）。ポーション・アンチドートは店で買える消耗品
  herb: "ハーブ",
  glow_moss: "ヒカリゴケ",
  orchard_fruit: "ルビーアップル",
  tide_shell: "タイドシェル",
  iron_ore: "鉄鉱石",
  rock_salt: "岩塩",
  fish_small: "シルバーミノー",
  fish_big: "レイクトラウト",
  potion: "ポーション",
  // 森の村のハーブの店で買える。毒を治す（C7）
  antidote: "アンチドート",
  mp_potion: "マナポーション",
  hi_potion: "ハイポーション",
  hi_mp_potion: "ハイマナポーション",
  panacea: "パナケア",
  ...(Object.fromEntries(RECIPE_BOOK_IDS.map((id) => [id, recipeBookName(id)])) as Record<RecipeBookId, string>),
  // 夜の敵（E6）
  old_gold_coin: "アンティークコイン",
  ghost_cloth: "ファントムクロス",
  old_straw: "カカシのワラ",
  cursed_cloth: "カースドクロス",
  fairy_dust: "フェアリーダスト",
  old_bone: "ボーンフラグメント",
  rusty_sword: "ラスティソード",
};

/** アイテムの名前（持ち物の一覧や、拾ったときの表示に使う）。料理は「名前 ★品質」 */
export const ITEM_NAMES: Record<ItemId, string> = {
  ...BASE_ITEM_NAMES,
  ...(Object.fromEntries(
    DISH_ITEM_IDS.map((id) => {
      const d = parseDishItem(id)!;
      return [id, dishItemName(d.dish, d.quality)];
    }),
  ) as Record<DishItemId, string>),
  ...(Object.fromEntries(
    POTION_HIGH_ITEM_IDS.map((id) => {
      const p = parsePotionItem(id)!;
      return [id, potionItemName(p.potion, p.quality)];
    }),
  ) as Record<PotionItemId, string>),
};

/** アイテムの種類の一覧（持ち物の並び順にも使う） */
export const ITEM_IDS = Object.keys(ITEM_NAMES) as ItemId[];

export function isItemId(v: unknown): v is ItemId {
  return typeof v === "string" && Object.hasOwn(ITEM_NAMES, v);
}

/** 持ち物の1種類ぶん */
export interface InventoryEntry {
  item: ItemId;
  count: number;
}

/** 落ちたアイテムに、この距離（m。キャラの中心から）まで近づくと拾う */
export const PICKUP_RADIUS = 1.6;

/** 落ちてから拾えるようになるまでの時間（秒。落ちる様子を見せるため） */
export const DROP_PICKUP_DELAY_SEC = 1;

/** 拾われないまま、この時間（秒）が過ぎたら消える */
export const DROP_LIFETIME_SEC = 60;

/** 倒した敵のまわりの、この半径（m）の中に散らばって落ちる */
export const DROP_SCATTER_M = 0.9;

/** 部屋に落ちていてよいアイテムの最大数（超えたら古いものから消す） */
export const MAX_DROPS = 80;

/** 1種類のアイテムを持てる最大の個数 */
export const MAX_ITEM_STACK = 999;
