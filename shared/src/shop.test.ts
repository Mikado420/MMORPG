import { describe, expect, it } from "vitest";
import {
  isRecipeBookId,
  ENEMY_DEFS,
  ITEM_IDS,
  NPCS,
  PLAZA_X,
  PLAZA_Z,
  POIS,
  SELL_PRICES,
  SHOPS,
  SHOP_MAX_COUNT,
  SHOP_RANGE,
  buyPrice,
  enemyExp,
  enemyGold,
  isShopCount,
  isShopId,
  shopAt,
  shopSpot,
  type EnemyKind,
} from "./index.js";

describe("お金と店", () => {
  it("すべてのアイテムに売値がある（正の整数）。買い取りは買値より安い", () => {
    for (const id of ITEM_IDS) {
      expect(Number.isInteger(SELL_PRICES[id])).toBe(true);
      // レシピ書は持ち物に入らないので売れない（0）
      if (!isRecipeBookId(id)) expect(SELL_PRICES[id]).toBeGreaterThan(0);
    }
    for (const shop of Object.values(SHOPS)) {
      for (const s of shop.stock) expect(SELL_PRICES[s.item]).toBeLessThan(s.price);
    }
  });

  it("店の場所：王都は商人の NPC、休憩所は見どころの場所。そこでだけ店が開く", () => {
    const merchant = NPCS.find((n) => n.role === "merchant")!;
    expect(shopSpot("market")).toEqual({ x: PLAZA_X + merchant.dx, z: PLAZA_Z + merchant.dz });
    const rest = POIS.find((p) => p.look === "rest")!;
    expect(shopSpot("rest")).toEqual({ x: rest.x, z: rest.z });
    expect(shopAt(shopSpot("market").x, shopSpot("market").z)?.id).toBe("market");
    expect(shopAt(rest.x + SHOP_RANGE - 0.1, rest.z)?.id).toBe("rest");
    expect(shopAt(rest.x + SHOP_RANGE + 0.5, rest.z)).toBeNull();
    expect(shopAt(0, 0)).toBeNull();
  });

  it("買値と、売り買いの入力の確かめ", () => {
    expect(buyPrice(SHOPS.market, "potion")).toBe(30);
    expect(buyPrice(SHOPS.market, "herb")).toBeNull();
    expect(isShopId("market")).toBe(true);
    expect(isShopId("nope")).toBe(false);
    expect(isShopCount(1)).toBe(true);
    expect(isShopCount(SHOP_MAX_COUNT)).toBe(true);
    for (const bad of [0, -1, 1.5, SHOP_MAX_COUNT + 1, "3", NaN, Infinity, null, undefined]) expect(isShopCount(bad)).toBe(false);
  });

  it("敵のゴールド：経験値に比例（切り上げ、1 以上）。経験値のない敵（かかし）は 0。レベルが高いほど増える", () => {
    expect(enemyGold("scarecrow", 1)).toBe(0);
    for (const kind of Object.keys(ENEMY_DEFS) as EnemyKind[]) {
      if (enemyExp(kind, 1) > 0) expect(enemyGold(kind, 1)).toBeGreaterThanOrEqual(1);
      expect(enemyGold(kind, 5)).toBeGreaterThanOrEqual(enemyGold(kind, 1));
    }
  });
});
