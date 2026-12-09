// 料理の種類と、料理のアイテム（E7）。料理は品質（★1〜5）ごとに別のアイテムとして持ち物に入る

export type DishId =
  | "meat_skewer"
  | "fish_soup"
  | "boar_stew"
  | "shell_porridge"
  | "wind_salad"
  | "frog_fritter"
  | "apple_tart"
  | "moss_soup"
  | "trout_meuniere";
export const DISH_IDS: readonly DishId[] = ["meat_skewer", "fish_soup", "boar_stew", "shell_porridge", "wind_salad", "frog_fritter", "apple_tart", "moss_soup", "trout_meuniere"];

export const DISH_NAMES: Record<DishId, string> = {
  meat_skewer: "ワイルドミートのグリル",
  fish_soup: "シルバーミノーのスープ",
  boar_stew: "ボアミートのシチュー",
  shell_porridge: "シーフードリゾット",
  wind_salad: "翠風のハーブサラダ",
  frog_fritter: "フロッグレッグのフリット",
  apple_tart: "ルビーアップルのタルト",
  moss_soup: "ヒカリゴケの薬膳スープ",
  trout_meuniere: "レイクトラウトのムニエル",
};

/** 料理の品質の最大（装備と同じ★5） */
export const DISH_MAX_STAR = 5;

export type DishStar = 1 | 2 | 3 | 4 | 5;
const STARS: readonly DishStar[] = [1, 2, 3, 4, 5];

/** 持ち物に入る料理のアイテム id（料理の種類と品質） */
export type DishItemId = `dish_${DishId}_${DishStar}`;

export function dishItemId(dish: DishId, quality: number): DishItemId {
  const q = Math.min(DISH_MAX_STAR, Math.max(1, Math.round(quality)));
  return `dish_${dish}_${q}` as DishItemId;
}

/** 持ち物に入る料理のアイテム id の一覧（種類ごと、品質の低い順） */
export const DISH_ITEM_IDS: readonly DishItemId[] = DISH_IDS.flatMap((d) => STARS.map((q) => dishItemId(d, q)));

/** 料理のアイテムの名前（例「ワイルドミートのグリル ★3」） */
export function dishItemName(dish: DishId, quality: number): string {
  return `${DISH_NAMES[dish]} ★${quality}`;
}

/** アイテム id が料理なら、その種類と品質。違えば null */
export function parseDishItem(item: unknown): { dish: DishId; quality: number } | null {
  if (typeof item !== "string") return null;
  const m = /^dish_([a-z_]+)_([1-5])$/.exec(item);
  if (!m) return null;
  const dish = DISH_IDS.find((d) => d === m[1]);
  return dish ? { dish, quality: Number(m[2]) } : null;
}

export function isDishId(v: unknown): v is DishId {
  return typeof v === "string" && (DISH_IDS as readonly string[]).includes(v);
}
