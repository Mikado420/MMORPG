import { describe, expect, it } from "vitest";
import {
  BREW_DEFS,
  DISH_DEFS,
  ITEM_NAMES,
  RECIPE_BOOKS,
  RECIPE_BOOK_IDS,
  RECIPE_BOOK_PRICES,
  SHOPS,
  buffCrit,
  buffEvade,
  buffMagicMult,
  buffMaxMpMult,
  dishItemId,
  isBrewKnown,
  isDishKnown,
  migrateSave,
  newPlayerSave,
  potionEffect,
  statEvadeChance,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { createPlayerSim } from "./playerSim.js";
import { poisonPlayer, useItemOn } from "./playerStatus.js";

const buff = (dish: keyof typeof DISH_DEFS, quality = 1) => ({ dish, quality, left: 10 });

describe("新しい料理4つ（効果がステータスの計算に入る）", () => {
  it("最初から作れるのは2つ、あとの2つはレシピ書が要る", () => {
    expect(isDishKnown("frog_fritter", [])).toBe(true);
    expect(isDishKnown("apple_tart", [])).toBe(true);
    expect(isDishKnown("moss_soup", [])).toBe(false);
    expect(isDishKnown("trout_meuniere", ["trout_meuniere"])).toBe(true);
  });

  it("避ける率・会心率・最大MP・魔法の威力が、品質が高いほど上がる", () => {
    expect(buffEvade(buff("frog_fritter", 5))).toBeGreaterThan(buffEvade(buff("frog_fritter", 1)));
    expect(buffEvade(buff("frog_fritter"))).toBeGreaterThan(0);
    expect(buffCrit(buff("trout_meuniere"))).toBeGreaterThan(0);
    expect(buffMaxMpMult(buff("moss_soup", 3))).toBeGreaterThan(buffMaxMpMult(buff("moss_soup", 1)));
    expect(buffMagicMult(buff("apple_tart"))).toBeGreaterThan(1);
    // 別の効き目の料理や、切れた効き目は何も足さない
    expect(buffEvade(buff("trout_meuniere"))).toBe(0);
    expect(buffMaxMpMult(null)).toBe(1);
    expect(buffMagicMult({ ...buff("apple_tart"), left: 0 })).toBe(1);
  });

  it("食べると、最大MPと魔法の威力が実際に増える", () => {
    const save = newPlayerSave("x");
    save.job = "mage";
    const p = new PlayerProgress(save);
    const baseMp = p.maxMp();
    const basePower = p.statPower();
    p.addItem(dishItemId("moss_soup", 1), 1);
    p.addItem(dishItemId("apple_tart", 1), 1);
    expect(p.eat(dishItemId("moss_soup", 1))).toBe(true);
    expect(p.maxMp()).toBeGreaterThan(baseMp);
    expect(p.statPower()).toBe(basePower);
    expect(p.eat(dishItemId("apple_tart", 1))).toBe(true);
    expect(p.maxMp()).toBe(baseMp);
    expect(p.statPower()).toBeGreaterThan(basePower);
    expect(statEvadeChance(p.statsNow())).toBe(0);
  });

  it("材料はすべて持ち物にあるアイテム", () => {
    for (const d of Object.values(DISH_DEFS)) for (const m of d.materials) expect(ITEM_NAMES[m.item]).toBeTruthy();
    for (const d of Object.values(BREW_DEFS)) for (const m of d.materials) expect(ITEM_NAMES[m.item]).toBeTruthy();
  });
});

describe("新しい調合2つ", () => {
  it("どちらもレシピ書が要る。ハイマナポーションは MP を大きく、パナケアは毒を治す", () => {
    expect(isBrewKnown("hi_mp_potion", [])).toBe(false);
    expect(isBrewKnown("panacea", ["panacea"])).toBe(true);
    expect(potionEffect("hi_mp_potion", 1).mpRatio).toBeGreaterThan(potionEffect("mp_potion", 1).mpRatio);
    expect(potionEffect("panacea", 1).cure).toBe(true);
  });

  it("パナケアで毒が治る。毒でないときは使わない", () => {
    const p = new PlayerProgress(newPlayerSave("x"));
    p.addItem("panacea", 2);
    const sim = createPlayerSim(0, 0, p);
    expect(useItemOn(sim, "panacea")).toBe(false);
    poisonPlayer(sim);
    expect(sim.poisonLeft).toBeGreaterThan(0);
    expect(useItemOn(sim, "panacea")).toBe(true);
    expect(sim.poisonLeft).toBe(0);
    expect(p.count("panacea")).toBe(1);
  });

  it("ハイマナポーションで MP が戻る", () => {
    const p = new PlayerProgress(newPlayerSave("x"));
    p.addItem("hi_mp_potion", 1);
    const sim = createPlayerSim(0, 0, p);
    sim.move.mp = 0;
    expect(useItemOn(sim, "hi_mp_potion")).toBe(true);
    expect(sim.move.mp).toBe(Math.round(p.maxMp() * 0.7));
  });
});

describe("レシピ書を売る店", () => {
  const gold = (n: number): PlayerProgress => {
    const p = new PlayerProgress(newPlayerSave("x"));
    p.addGold(n);
    return p;
  };

  it("湖畔の村と森の村の店で売っている", () => {
    expect(SHOPS.tackle.stock.map((s) => s.item)).toContain("book_trout_meuniere");
    const herb = SHOPS.herbalist.stock.map((s) => s.item);
    for (const b of ["book_moss_soup", "book_hi_mp_potion", "book_panacea"]) expect(herb).toContain(b);
    expect(RECIPE_BOOK_IDS).toHaveLength(4);
  });

  it("買うとすぐレシピを覚え、持ち物には入らない。二度は買えない。保存しても残る", () => {
    const p = gold(5000);
    const shop = SHOPS.herbalist;
    expect(p.buy(shop, "book_panacea", 1)).toMatchObject({ ok: true, gold: 5000 - RECIPE_BOOK_PRICES.book_panacea });
    expect(p.knownPotions()).toContain("panacea");
    expect(p.count("book_panacea")).toBe(0);
    expect(p.buy(shop, "book_panacea", 1)).toEqual({ ok: false, reason: "known" });
    expect(p.buy(shop, "book_moss_soup", 1)).toMatchObject({ ok: true });
    expect(p.knownDishes()).toContain("moss_soup");
    const loaded = new PlayerProgress(migrateSave(JSON.parse(JSON.stringify(p.toSave())))!);
    expect(loaded.knownPotions()).toContain("panacea");
    expect(loaded.knownDishes()).toContain("moss_soup");
  });

  it("お金が足りない・別の店・2冊まとめては買えない", () => {
    expect(gold(10).buy(SHOPS.herbalist, "book_panacea", 1)).toEqual({ ok: false, reason: "no_gold" });
    expect(gold(5000).buy(SHOPS.tackle, "book_panacea", 1)).toEqual({ ok: false, reason: "not_sold" });
    expect(gold(5000).buy(SHOPS.herbalist, "book_panacea", 2)).toEqual({ ok: false, reason: "bad_count" });
    expect(Object.keys(RECIPE_BOOKS)).toEqual(RECIPE_BOOK_IDS);
  });
});
