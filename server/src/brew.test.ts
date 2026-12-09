import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BREW_DEFS,
  BREW_SPREAD,
  BREW_ZONE_HALF,
  FOREST_NPCS,
  HEIGHTMAP_SIZE,
  HI_POTION_HEAL_HP,
  NPCS,
  POTION_HEAL_HP,
  SELL_PRICES,
  brewStopScore,
  jobMaxMp,
  migrateSave,
  minBrewSec,
  newPlayerSave,
  npcSpot,
  parsePotionItem,
  potionEffect,
  potionItemId,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const town = npcSpot(NPCS.find((n) => n.role === "alchemist")!);
const forest = npcSpot(FOREST_NPCS.find((n) => n.role === "alchemist")!);
const PERFECT = (n: number): number[] => Array.from({ length: n }, () => 100);
const POTION = BREW_DEFS.potion;

function brewer(level = 1, sets = 10): PlayerProgress {
  const save = newPlayerSave("調合師");
  save.crafts.brewing = { level, exp: 0 };
  const p = new PlayerProgress(save);
  for (const m of POTION.materials) p.addItem(m.item, m.count * sets);
  return p;
}

describe("調合の点数・品質", () => {
  it("目標の色に近いほど高く、遠すぎる・止め損ねは 0 点", () => {
    expect(brewStopScore(0.5, 0.5)).toBe(100);
    expect(brewStopScore(0.5 + BREW_ZONE_HALF, 0.5)).toBe(100);
    const mid = brewStopScore(0.5 + BREW_ZONE_HALF + (BREW_SPREAD - BREW_ZONE_HALF) / 2, 0.5);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
    expect(brewStopScore(0.5 + BREW_SPREAD, 0.5)).toBe(0);
    expect(brewStopScore(null, 0.5)).toBe(0);
  });

  it("品質は成績の平均で決まり、調合のレベルが上限になる。薬は品質ごとの別アイテム", () => {
    const p = brewer(1);
    expect(p.finishBrew("potion", 2, PERFECT(POTION.stages))).toMatchObject({ ok: true, count: 2, raw: 5, quality: 1, capped: true });
    expect(p.count("potion")).toBe(2);
    const high = brewer(14);
    expect(high.finishBrew("potion", 1, PERFECT(POTION.stages))).toMatchObject({ ok: true, quality: 5 });
    expect(high.count("potion_5")).toBe(1);
    expect(high.count("potion")).toBe(0);
  });

  it("素材・レベルが足りないときは作らない", () => {
    expect(brewer(1, 0).finishBrew("potion", 1, PERFECT(3))).toEqual({ ok: false, reason: "no_material" });
    const p = brewer(1);
    for (const m of BREW_DEFS.hi_potion.materials) p.addItem(m.item, m.count);
    expect(p.checkBrew("hi_potion", 1)).toBe("level");
    expect(p.checkBrew("nothing", 1)).toBe("unknown_recipe");
    expect(p.checkBrew("potion", 11)).toBe("bad_count");
  });
});

describe("薬の品質と回復量・店の薬との重なり", () => {
  it("★が高いほど回復量が多い。★1は店のポーションと同じ", () => {
    expect(potionEffect("potion", 1).hp).toBe(POTION_HEAL_HP);
    expect(potionEffect("potion", 5).hp).toBeGreaterThan(potionEffect("potion", 3).hp);
    expect(potionEffect("hi_potion", 1).hp).toBe(HI_POTION_HEAL_HP);
    expect(potionEffect("mp_potion", 5).mpRatio).toBeGreaterThan(potionEffect("mp_potion", 1).mpRatio);
    expect(potionEffect("antidote", 1)).toEqual({ hp: 0, mpRatio: 0, cure: true });
    expect(potionEffect("antidote", 4).hp).toBeGreaterThan(0);
  });

  it("★1は店の薬と同じアイテムなので重なって数える。★2以上は別に数える", () => {
    expect(potionItemId("potion", 1)).toBe("potion");
    expect(parsePotionItem("potion")).toEqual({ potion: "potion", quality: 1 });
    expect(parsePotionItem("antidote_3")).toEqual({ potion: "antidote", quality: 3 });
    expect(parsePotionItem("herb")).toBeNull();
    expect(parsePotionItem("potion_6")).toBeNull();
    const p = brewer(1);
    p.addItem("potion", 5); // 店で買った
    p.finishBrew("potion", 3, PERFECT(POTION.stages)); // ★1（レベル1の上限）
    expect(p.count("potion")).toBe(8);
    const high = brewer(14);
    high.addItem("potion", 5);
    high.finishBrew("potion", 3, PERFECT(POTION.stages));
    expect(high.count("potion")).toBe(5);
    expect(high.count("potion_5")).toBe(3);
    expect(SELL_PRICES.potion_5).toBeGreaterThan(SELL_PRICES.potion);
  });

  it("古い保存データ（調合の欄がない）は、調合レベル1で読め、持っているポーション・アンチドートはそのまま", () => {
    const old = JSON.parse(JSON.stringify(newPlayerSave("古い人"))) as Record<string, unknown>;
    old.crafts = { smithing: { level: 3, exp: 5 }, cooking: { level: 2, exp: 1 } };
    old.items = [{ item: "potion", count: 4 }, { item: "antidote", count: 2 }];
    const save = migrateSave(old)!;
    expect(save.crafts.brewing).toEqual({ level: 1, exp: 0 });
    expect(save.crafts.cooking.level).toBe(2);
    const p = new PlayerProgress(save);
    expect(p.count("potion")).toBe(4);
    expect(p.count("antidote")).toBe(2);
  });
});

describe("調合のミニゲーム・薬を使う（WorldSim）", () => {
  const setup = (at = town, progress = brewer()) => {
    let now = 1_000_000;
    const sim = new WorldSim(heights, { now: () => now });
    sim.addPlayer("a", at, progress);
    return { sim, progress, wait: (sec: number) => (now += sec * 1000) };
  };

  it("王都でも森の村でも、調合師の近くで始め、十分な時間をかけて送ると作れる", () => {
    for (const at of [{ x: town.x, z: town.z + 1 }, { x: forest.x, z: forest.z + 1 }]) {
      const { sim, progress, wait } = setup(at);
      expect(sim.brewStart("a", "potion", 2)).toEqual({ ok: true, recipe: "potion", count: 2, stages: POTION.stages });
      wait(minBrewSec(POTION.stages) + 0.5);
      expect(sim.brewFinish("a", PERFECT(POTION.stages))).toMatchObject({ ok: true, count: 2 });
      expect(progress.count("potion")).toBe(2);
    }
  });

  it("遠い・短すぎる時間・始めていないときは作らない", () => {
    const far = setup({ x: town.x, z: town.z - 40 });
    expect(far.sim.brewStart("a", "potion", 1)).toEqual({ ok: false, reason: "far" });
    const { sim, progress, wait } = setup({ x: town.x, z: town.z + 1 });
    expect(sim.brewFinish("a", PERFECT(3))).toEqual({ ok: false, reason: "no_session" });
    sim.brewStart("a", "potion", 1);
    wait(0.5);
    expect(sim.brewFinish("a", PERFECT(3))).toEqual({ ok: false, reason: "too_fast" });
    expect(progress.count("herb")).toBe(30);
  });

  it("品質の高いポーションほど多く回復する。HP が満タンなら使わない", () => {
    const p = brewer();
    p.addItem("potion_5", 2);
    p.addItem("antidote_3", 1);
    const { sim } = setup(town, p);
    const max = sim.stats("a")!.maxHp;
    expect(sim.useItem("a", "potion_5")).toBe(false);
    sim.setHp("a", 1);
    expect(sim.useItem("a", "potion_5")).toBe(true);
    expect(sim.snapshot()[0]!.hp).toBe(Math.min(max, 1 + potionEffect("potion", 5).hp));
    expect(p.count("potion_5")).toBe(1);
    expect(sim.useItem("a", "antidote_3")).toBe(false); // 毒ではない
    expect(p.count("antidote_3")).toBe(1);
  });

  it("MP ポーションは MP が減っているときだけ使え、割合で回復する", () => {
    const p = brewer();
    p.addItem("mp_potion_3", 2);
    const { sim } = setup(town, p);
    expect(sim.useItem("a", "mp_potion_3")).toBe(false);
    sim.setMp("a", 0);
    expect(sim.useItem("a", "mp_potion_3")).toBe(true);
    const max = jobMaxMp(p.job);
    expect(sim.snapshot()[0]!.mp).toBe(Math.round(max * potionEffect("mp_potion", 3).mpRatio));
  });
});
