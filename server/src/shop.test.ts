import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BLESS_ATTACK_MULT,
  BLESS_DAMAGE_TAKEN_MULT,
  HEIGHTMAP_SIZE,
  MAX_GOLD,
  MAX_ITEM_STACK,
  POIS,
  POTION_HEAL_HP,
  SELL_PRICES,
  SHOPS,
  SHOP_MAX_COUNT,
  SIM_DT,
  STARTER_STATS,
  calcDamage,
  enemyGold,
  enemyStats,
  expandCamps,
  migrateSave,
  shopSpot,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
const MARKET = shopSpot("market");
const REST = shopSpot("rest");
const TACKLE = shopSpot("tackle");

function shopSim(at = MARKET, progress = new PlayerProgress()) {
  const sim = new WorldSim(heights, { spawns: [] });
  sim.addPlayer("a", at, progress);
  sim.takeInventoryUpdates();
  return { sim, progress };
}

describe("店の売り買い（WorldSim）", () => {
  it("ポーションを買うと、ゴールドが減って持ち物が増える。更新の知らせが出る", () => {
    const p = new PlayerProgress();
    p.addGold(100);
    const { sim } = shopSim(MARKET, p);
    expect(sim.shop("a", "buy", "potion", 2)).toEqual({
      shop: "market",
      out: { ok: true, action: "buy", item: "potion", count: 2, gold: 100 - 2 * SHOPS.market.stock[0]!.price },
    });
    expect(p.gold).toBe(40);
    expect(p.count("potion")).toBe(2);
    expect(sim.takeInventoryUpdates().map(([id]) => id)).toEqual(["a"]);
    // 休憩所の行商人は、別の値段
    sim.teleport("a", REST.x, REST.z);
    expect(sim.shop("a", "buy", "potion", 1)).toMatchObject({ shop: "rest", out: { ok: true, gold: 0 } });
    expect(sim.shop("a", "buy", "potion", 1)).toMatchObject({ shop: "rest", out: { ok: false, reason: "no_gold" } });
  });

  it("湖畔の村の釣り具屋でも、ポーションを買え、湖の素材を売れる", () => {
    const p = new PlayerProgress();
    p.addGold(SHOPS.tackle.stock[0]!.price);
    p.addItem("catfish_whisker", 2);
    const { sim } = shopSim(TACKLE, p);
    expect(sim.shop("a", "buy", "potion", 1)).toMatchObject({ shop: "tackle", out: { ok: true, gold: 0 } });
    expect(sim.shop("a", "sell", "catfish_whisker", 2)).toMatchObject({ shop: "tackle", out: { ok: true, gold: SELL_PRICES.catfish_whisker * 2 } });
    expect(p.count("catfish_whisker")).toBe(0);
  });

  it("買えないとき：ゴールド不足・売っていない・個数がおかしい・持ちきれない。何も変わらない", () => {
    const p = new PlayerProgress();
    p.addGold(29);
    const { sim } = shopSim(MARKET, p);
    const fail = (item: unknown, count: unknown) => sim.shop("a", "buy", item, count)!.out;
    expect(fail("potion", 1)).toEqual({ ok: false, reason: "no_gold" });
    expect(fail("herb", 1)).toEqual({ ok: false, reason: "not_sold" });
    expect(fail("nothing", 1)).toEqual({ ok: false, reason: "unknown_item" });
    expect(fail(7, 1)).toEqual({ ok: false, reason: "unknown_item" });
    for (const bad of [0, -3, 1.5, SHOP_MAX_COUNT + 1, "2", null, NaN]) expect(fail("potion", bad)).toEqual({ ok: false, reason: "bad_count" });
    expect(p.gold).toBe(29);
    expect(p.count("potion")).toBe(0);
    // 持てる数の上限を超える買い物は断る
    const rich = new PlayerProgress();
    rich.addGold(MAX_GOLD);
    rich.addItem("potion", MAX_ITEM_STACK - 1);
    const r = shopSim(MARKET, rich);
    expect(r.sim.shop("a", "buy", "potion", 2)!.out).toEqual({ ok: false, reason: "full" });
    expect(rich.gold).toBe(MAX_GOLD);
    expect(r.sim.shop("a", "buy", "potion", 1)!.out).toMatchObject({ ok: true });
  });

  it("素材を売ると、決まった値段のゴールドが入る。持っている数より多くは売れない", () => {
    const p = new PlayerProgress();
    p.addItem("herb", 5);
    p.addItem("chief_horn", 1);
    const { sim } = shopSim(MARKET, p);
    expect(sim.shop("a", "sell", "herb", 3)).toEqual({ shop: "market", out: { ok: true, action: "sell", item: "herb", count: 3, gold: 3 * SELL_PRICES.herb } });
    expect(p.count("herb")).toBe(2);
    expect(sim.shop("a", "sell", "herb", 3)!.out).toEqual({ ok: false, reason: "no_item" });
    expect(sim.shop("a", "sell", "fish_big", 1)!.out).toEqual({ ok: false, reason: "no_item" });
    expect(sim.shop("a", "sell", "herb", 0)!.out).toEqual({ ok: false, reason: "bad_count" });
    expect(sim.shop("a", "sell", "nothing", 1)!.out).toEqual({ ok: false, reason: "unknown_item" });
    expect(sim.shop("a", "sell", "chief_horn", 1)!.out).toMatchObject({ ok: true });
    expect(p.gold).toBe(3 * SELL_PRICES.herb + SELL_PRICES.chief_horn);
    // 売り買いを繰り返しても、ゴールドが増える一方にはならない（買値 > 売値）
    const loop = new PlayerProgress();
    loop.addGold(300);
    const l = shopSim(MARKET, loop);
    for (let i = 0; i < 10; i++) {
      l.sim.shop("a", "buy", "potion", 1);
      l.sim.shop("a", "sell", "potion", 1);
    }
    expect(loop.gold).toBeLessThan(300);
  });

  it("売ってもゴールドは上限を超えない", () => {
    const p = new PlayerProgress();
    p.addGold(MAX_GOLD - 1);
    p.addItem("fish_big", 3);
    const { sim } = shopSim(MARKET, p);
    expect(sim.shop("a", "sell", "fish_big", 3)!.out).toMatchObject({ ok: true, gold: MAX_GOLD });
  });

  it("店から遠い・倒れているときは売り買いできない", () => {
    const p = new PlayerProgress();
    p.addGold(500);
    p.addItem("herb", 1);
    const { sim } = shopSim(MARKET, p);
    sim.teleport("a", MARKET.x + 30, MARKET.z);
    expect(sim.shop("a", "buy", "potion", 1)).toEqual({ shop: null, out: { ok: false, reason: "far" } });
    expect(sim.shop("a", "sell", "herb", 1)).toEqual({ shop: null, out: { ok: false, reason: "far" } });
    sim.teleport("a", MARKET.x, MARKET.z);
    sim.setHp("a", 0);
    expect(sim.shop("a", "buy", "potion", 1)!.out).toEqual({ ok: false, reason: "dead" });
    expect(p.gold).toBe(500);
    expect(p.count("herb")).toBe(1);
    expect(sim.shop("nobody", "buy", "potion", 1)).toBeNull();
  });

  it("ゴールドは保存され、読み直しても残る", () => {
    const p = new PlayerProgress();
    p.addGold(123);
    p.addItem("potion", 2);
    const loaded = new PlayerProgress(migrateSave(JSON.parse(JSON.stringify(p.toSave())))!);
    expect(loaded.gold).toBe(123);
    expect(loaded.count("potion")).toBe(2);
    expect(loaded.dirty).toBe(false);
  });
});

describe("ポーションを使う", () => {
  it("HP が減っているときだけ使え、決まった量だけ回復する（最大 HP は超えない）", () => {
    const p = new PlayerProgress();
    p.addItem("potion", 3);
    const { sim } = shopSim(MARKET, p);
    const max = sim.stats("a")!.maxHp;
    // 満タンのときは使わない（もったいないので）
    sim.useItem("a", "potion");
    expect(p.count("potion")).toBe(3);
    sim.setHp("a", 10);
    sim.useItem("a", "potion");
    expect(sim.snapshot()[0]!.hp).toBe(Math.min(max, 10 + POTION_HEAL_HP));
    expect(p.count("potion")).toBe(2);
    expect(sim.takeInventoryUpdates().map(([id]) => id)).toEqual(["a"]);
    sim.setHp("a", max - 1);
    sim.useItem("a", "potion");
    expect(sim.snapshot()[0]!.hp).toBe(max);
  });

  it("持っていない・倒れている・ポーションでないアイテムは使えない", () => {
    const p = new PlayerProgress();
    p.addItem("herb", 2);
    const { sim } = shopSim(MARKET, p);
    sim.setHp("a", 5);
    sim.useItem("a", "potion");
    sim.useItem("a", "herb");
    sim.useItem("a", { x: 1 });
    expect(sim.snapshot()[0]!.hp).toBe(5);
    expect(p.count("herb")).toBe(2);
    p.addItem("potion", 1);
    sim.setHp("a", 0);
    sim.useItem("a", "potion");
    expect(p.count("potion")).toBe(1);
    expect(sim.snapshot()[0]!.hp).toBe(0);
  });
});

/** 草原の、平らで入れる場所 */
const FIELD = { x: -30, z: -570 };

describe("敵を倒すとゴールドが手に入る", () => {
  function fight(progress = new PlayerProgress(), players = ["a"]) {
    const sim = new WorldSim(heights, { spawns: expandCamps([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]), rng: () => 0 });
    players.forEach((id, i) => sim.addPlayer(id, { x: FIELD.x + i, z: FIELD.z - 1.5 }, i === 0 ? progress : undefined));
    let seq = 0;
    for (let i = 0; i < 400 && sim.enemySnapshot()[0]!.hp > 0; i++) {
      for (const id of players) sim.receiveInputs(id, [{ seq: ++seq, mx: 0, mz: 0.01, dodge: false, attack: true }]);
      sim.tick(TICK_MS);
    }
    expect(sim.enemySnapshot()[0]!.hp).toBe(0);
    return sim;
  }

  it("倒した人に、決まった額が入り、持ち物の更新が出る", () => {
    const p = new PlayerProgress();
    const sim = fight(p);
    expect(enemyGold("slime", 1)).toBeGreaterThan(0);
    expect(p.gold).toBe(enemyGold("slime", 1));
    expect(sim.takeInventoryUpdates().map(([id]) => id)).toContain("a");
  });

  it("ダメージを与えた全員に入る", () => {
    const sim = fight(new PlayerProgress(), ["a", "b"]);
    expect(sim.progressOf("a")!.gold).toBe(enemyGold("slime", 1));
    expect(sim.progressOf("b")!.gold).toBe(enemyGold("slime", 1));
  });

  it("かかしを倒してもゴールドは出ない", () => {
    expect(enemyGold("scarecrow", 1)).toBe(0);
  });
});

describe("女神像の強化（攻撃力アップ・受けるダメージ減）", () => {
  const STATUE = POIS.find((p) => p.look === "statue")!;

  /** スライムに1回だけ殴って、与えたダメージを返す（bless すると祈ってから） */
  function firstHitDamage(bless: boolean): number {
    const sim = new WorldSim(heights, { spawns: expandCamps([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]), rng: () => 0.5 });
    sim.addPlayer("a", STATUE);
    if (bless) expect(sim.poiUse("a", STATUE.id)).toMatchObject({ result: { ok: true } });
    sim.teleport("a", FIELD.x, FIELD.z - 1.5);
    sim.receiveInputs("a", [{ seq: 1, mx: 0, mz: 0.01, dodge: false, attack: true }]);
    sim.tick(TICK_MS);
    const hit = sim.takeHits().find((h) => h.attackerId === "a")!;
    return hit.damage;
  }

  it("祈ったあとは、与えるダメージが増える", () => {
    const base = firstHitDamage(false);
    const blessed = firstHitDamage(true);
    expect(blessed).toBeGreaterThan(base);
    expect(blessed).toBe(calcDamage(STARTER_STATS.attack * BLESS_ATTACK_MULT, "none", enemyStats("slime", 1)));
  });

  it("祈ったあとは、受けるダメージが減る", () => {
    const damageTaken = (bless: boolean): number => {
      const sim = new WorldSim(heights, { spawns: expandCamps([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]), rng: () => 0.5 });
      sim.addPlayer("a", STATUE);
      if (bless) sim.poiUse("a", STATUE.id);
      sim.teleport("a", FIELD.x, FIELD.z + 5);
      for (let i = 0; i < 6 / SIM_DT; i++) {
        sim.tick(TICK_MS);
        const hit = sim.takeHits().find((h) => h.targetId === "a");
        if (hit) return hit.damage;
      }
      throw new Error("攻撃を受けなかった");
    };
    const base = damageTaken(false);
    const blessed = damageTaken(true);
    expect(blessed).toBeLessThan(base);
    expect(blessed).toBe(Math.max(1, Math.round(base * BLESS_DAMAGE_TAKEN_MULT)));
  });
});
