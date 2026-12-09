import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  PLAYER_RESPAWN_SEC,
  POISON_MIN_HP,
  POISON_SEC,
  POIS,
  SHOPS,
  SIM_DT,
  SPRING_RESPAWN_SEC,
  expandCamps,
  jobMaxMp,
  poisonDamage,
  shopSpot,
  slamCenter,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 古樹の森（C7）：トレントの叩きつけ、マッシドのポイズンスポア、毒とアンチドート、精霊の泉、森の村の薬草屋

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

/** 草原の、平らで入れる場所 */
const FIELD = { x: -30, z: -570 };

function makeSim(camps: EnemyCamp[] = [], now?: () => number): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(camps), rng: () => 0.5, now });
}

const enemy = (sim: WorldSim, id: string): EnemySnapshot => sim.enemySnapshot().find((e) => e.id === id)!;
const player = (sim: WorldSim, id: string) => sim.snapshot().find((p) => p.id === id)!;

function step(sim: WorldSim, ids: string[], seq: number): void {
  for (const id of ids) sim.receiveInputs(id, [{ seq, mx: 0, mz: 0, dodge: false }]);
  sim.tick(TICK_MS);
}

/** マッシドを1体置き、すぐに倒して、そばに胞子の雲を残した部屋 */
function sporeRoom(playerAt = { x: FIELD.x + 1.5, z: FIELD.z }, progress = new PlayerProgress()) {
  const sim = makeSim([{ kind: "poison_shroom", level: 17, ...FIELD, count: 1, spread: 0 }]);
  sim.addPlayer("a", playerAt, progress);
  const shroom = sim.enemies.get("poison_shroom-1")!;
  expect(sim.enemies.damage(shroom, 1e6, "a")).toBe(true);
  expect(sim.enemies.spores.count).toBe(1);
  return sim;
}

describe("トレントの叩きつけ", () => {
  const camp: EnemyCamp = { kind: "treant", level: 21, ...FIELD, count: 1, spread: 0 };

  it("振り上げのあと、前の円の中にいる全員に当たる", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 4 });
    sim.addPlayer("b", { x: FIELD.x + 1.5, z: FIELD.z + 5.5 });
    let seq = 0;
    for (let i = 0; i < 200 && enemy(sim, "treant-1").act !== "windup"; i++) step(sim, ["a", "b"], ++seq);
    expect(enemy(sim, "treant-1").act).toBe("windup");
    const t = enemy(sim, "treant-1");
    const c = slamCenter(ENEMY_DEFS.treant, t.x, t.z, t.facing);
    expect(Math.hypot(c.x - FIELD.x, c.z - (FIELD.z + 4))).toBeLessThan(2);
    sim.takeHits();
    for (let i = 0; i < ENEMY_DEFS.treant.windupSec / SIM_DT + 2; i++) step(sim, ["a", "b"], ++seq);
    const hit = new Set(sim.takeHits().map((h) => h.targetId));
    expect(hit).toEqual(new Set(["a", "b"]));
    expect(enemy(sim, "treant-1").act).toBe("dash");
    expect(player(sim, "a").hp).toBeLessThan(player(sim, "a").maxHp);
  });

  it("振り上げを見て離れれば当たらない（振り上げのあいだは向きを変えない）", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 4 });
    let seq = 0;
    for (let i = 0; i < 200 && enemy(sim, "treant-1").act !== "windup"; i++) step(sim, ["a"], ++seq);
    const facing = enemy(sim, "treant-1").facing;
    // 横へ大きく離れる
    sim.teleport("a", FIELD.x + 9, FIELD.z - 2);
    sim.takeHits();
    for (let i = 0; i < ENEMY_DEFS.treant.windupSec / SIM_DT + 2; i++) step(sim, ["a"], ++seq);
    expect(sim.takeHits().filter((h) => h.targetId === "a")).toEqual([]);
    expect(enemy(sim, "treant-1").facing).toBeCloseTo(facing, 3);
  });
});

describe("マッシドのポイズンスポアと、毒", () => {
  it("倒れた場所の胞子の雲の中にいると毒になり、少しずつ HP が減る（回復はしない）", () => {
    const sim = sporeRoom();
    sim.tick(TICK_MS);
    const me = player(sim, "a");
    expect(me.poison).toBe(POISON_SEC);
    const max = me.maxHp;
    sim.takeHits();
    for (let i = 0; i < 3 / SIM_DT + 1; i++) sim.tick(TICK_MS);
    expect(player(sim, "a").hp).toBe(max - 3 * poisonDamage(max));
    const hits = sim.takeHits().filter((h) => h.targetId === "a");
    expect(hits).toHaveLength(3);
    expect(hits[0]).toMatchObject({ attackerId: "poison", poison: true, damage: poisonDamage(max) });
  });

  it("雲から離れていれば毒にならない。雲は決まった時間で消え、毒もしばらくすると治る", () => {
    const far = sporeRoom({ x: FIELD.x + 10, z: FIELD.z });
    far.tick(TICK_MS);
    expect(player(far, "a").poison).toBe(0);

    const sim = sporeRoom();
    const sec = ENEMY_DEFS.poison_shroom.spores!.sec;
    for (let i = 0; i < sec / SIM_DT + 2; i++) sim.tick(TICK_MS);
    expect(sim.enemies.spores.count).toBe(0);
    // 雲の中にいるあいだは、毒の時間が元に戻り続ける
    expect(player(sim, "a").poison).toBe(POISON_SEC);
    for (let i = 0; i < POISON_SEC / SIM_DT + 2; i++) sim.tick(TICK_MS);
    expect(player(sim, "a").poison).toBe(0);
  });

  it("毒だけでは倒れない（HP は決まった値より下がらない）", () => {
    const sim = sporeRoom();
    sim.tick(TICK_MS);
    sim.setHp("a", 3);
    for (let i = 0; i < 6 / SIM_DT; i++) sim.tick(TICK_MS);
    expect(player(sim, "a").hp).toBe(POISON_MIN_HP);
  });

  it("アンチドートで治る。毒でないときは使わない。倒れて復活すると毒は消える", () => {
    const p = new PlayerProgress();
    p.addItem("antidote", 2);
    const sim = makeSim();
    sim.addPlayer("a", FIELD, p);
    sim.useItem("a", "antidote");
    expect(p.count("antidote")).toBe(2);

    const poisoned = sporeRoom({ x: FIELD.x + 1.5, z: FIELD.z }, p);
    poisoned.tick(TICK_MS);
    // 雲から出てから使う
    poisoned.teleport("a", FIELD.x + 20, FIELD.z);
    for (let i = 0; i < ENEMY_DEFS.poison_shroom.spores!.sec / SIM_DT + 2; i++) poisoned.tick(TICK_MS);
    expect(player(poisoned, "a").poison).toBeGreaterThan(0);
    poisoned.takeInventoryUpdates();
    expect(poisoned.useItem("a", "antidote")).toBe(true);
    expect(p.count("antidote")).toBe(1);
    expect(poisoned.takeInventoryUpdates().map(([id]) => id)).toEqual(["a"]);
    poisoned.tick(TICK_MS);
    expect(player(poisoned, "a").poison).toBe(0);

    // 倒れて復活すると消える
    const again = sporeRoom();
    again.tick(TICK_MS);
    again.setHp("a", 0);
    for (let i = 0; i < (PLAYER_RESPAWN_SEC + 1) / SIM_DT; i++) again.tick(TICK_MS);
    expect(player(again, "a").hp).toBe(player(again, "a").maxHp);
    expect(player(again, "a").poison).toBe(0);
  });
});

describe("精霊の泉", () => {
  const SPRING = POIS.find((p) => p.look === "spring")!;

  it("水を飲むと MP が満タンになり、しばらくは飲めない", () => {
    let now = 1_000_000;
    const sim = makeSim([], () => now);
    sim.addPlayer("a", { x: SPRING.x, z: SPRING.z });
    const max = jobMaxMp("swordsman");
    sim.setMp("a", 3);
    expect(sim.poiUse("a", SPRING.id)).toEqual({ result: { ok: true, poi: SPRING.id, kind: "sight", items: [], gold: 0, mp: max - 3 } });
    expect(player(sim, "a").mp).toBe(max);
    expect(sim.poiUse("a", SPRING.id)).toMatchObject({ result: { ok: false, reason: "cooldown" } });
    now += SPRING_RESPAWN_SEC * 1000;
    expect(sim.poiUse("a", SPRING.id)).toMatchObject({ result: { ok: true } });
  });

  it("ほかの森の見どころは眺めるだけ", () => {
    const camp = POIS.find((p) => p.look === "lumber")!;
    const sim = makeSim();
    sim.addPlayer("a", { x: camp.x, z: camp.z });
    expect(sim.poiUse("a", camp.id)).toMatchObject({ result: { ok: false, reason: "nothing" } });
  });
});

describe("森の村の薬草屋", () => {
  it("アンチドートを買える", () => {
    const p = new PlayerProgress();
    const price = SHOPS.herbalist.stock.find((s) => s.item === "antidote")!.price;
    p.addGold(price * 2);
    const sim = makeSim();
    const at = shopSpot("herbalist");
    sim.addPlayer("a", at, p);
    expect(sim.shop("a", "buy", "antidote", 2)).toMatchObject({ shop: "herbalist", out: { ok: true, item: "antidote", count: 2, gold: 0 } });
    expect(p.count("antidote")).toBe(2);
  });
});
