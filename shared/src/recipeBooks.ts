// 店で売るレシピ書（I3）。買うとすぐレシピを覚える（持ち物には入らない）。買えるか・覚えるかは server が決める

import { DISH_NAMES, type DishId } from "./dish.js";
import { POTION_NAMES, type PotionId } from "./potion.js";

export type RecipeBookId = "book_moss_soup" | "book_trout_meuniere" | "book_hi_mp_potion" | "book_panacea";

export type RecipeBookDef = { kind: "dish"; recipe: DishId } | { kind: "brew"; recipe: PotionId };

export const RECIPE_BOOKS: Record<RecipeBookId, RecipeBookDef> = {
  book_moss_soup: { kind: "dish", recipe: "moss_soup" },
  book_trout_meuniere: { kind: "dish", recipe: "trout_meuniere" },
  book_hi_mp_potion: { kind: "brew", recipe: "hi_mp_potion" },
  book_panacea: { kind: "brew", recipe: "panacea" },
};

export const RECIPE_BOOK_IDS = Object.keys(RECIPE_BOOKS) as RecipeBookId[];

/** レシピ書の値段（ゴールド） */
export const RECIPE_BOOK_PRICES: Record<RecipeBookId, number> = {
  book_moss_soup: 400,
  book_trout_meuniere: 350,
  book_hi_mp_potion: 600,
  book_panacea: 500,
};

export function isRecipeBookId(v: unknown): v is RecipeBookId {
  return typeof v === "string" && Object.hasOwn(RECIPE_BOOKS, v);
}

/** レシピ書の名前（例「レシピ書：パナケア」） */
export function recipeBookName(id: RecipeBookId): string {
  const d = RECIPE_BOOKS[id];
  return `レシピ書：${d.kind === "dish" ? DISH_NAMES[d.recipe] : POTION_NAMES[d.recipe]}`;
}
