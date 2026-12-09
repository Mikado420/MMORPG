import { describe, expect, it } from "vitest";
import { BREW_DEFS, DISH_DEFS, ITEM_IDS, RECIPE_DEFS, RECIPE_BOOK_IDS, SELL_PRICES, ITEM_SELL_HIGH, enhanceCost, EQUIP_MAX_PLUS, parseDishItem, parsePotionItem, type ItemId } from "./index.js";

// 使い道のない素材を作らない：どの素材も、レシピ・料理・調合・強化の素材になるか、高く売れる
function usedItems(): Set<string> {
  const used = new Set<string>();
  const add = (m: ReadonlyArray<{ item: string }>) => m.forEach((x) => used.add(x.item));
  Object.values(RECIPE_DEFS).forEach((r) => add(r.materials));
  Object.values(DISH_DEFS).forEach((d) => add(d.materials));
  Object.values(BREW_DEFS).forEach((b) => add(b.materials));
  for (const slot of ["weapon", "armor"] as const) {
    for (let plus = 0; plus < EQUIP_MAX_PLUS; plus++) add(enhanceCost(slot, plus).materials);
  }
  return used;
}

describe("素材の使い道", () => {
  it("すべての素材に、使い道（レシピ・強化）か高い売値がある", () => {
    const used = usedItems();
    const books = new Set<string>(RECIPE_BOOK_IDS);
    const bad = ITEM_IDS.filter((id: ItemId) => {
      if (books.has(id) || parseDishItem(id) || parsePotionItem(id)) return false;
      return !used.has(id) && SELL_PRICES[id] < ITEM_SELL_HIGH;
    });
    expect(bad).toEqual([]);
  });

  it("アンティークコインは100Gで売れる", () => {
    expect(SELL_PRICES.old_gold_coin).toBe(100);
  });
});
