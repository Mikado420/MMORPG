import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DUNGEON_LAYOUTS,
  HEIGHTMAP_SIZE,
  POIS,
  RING_ORDER,
  RING_SEQ_TIMEOUT_SEC,
  SIM_DT,
  migrateSave,
  type PoiDef,
} from "@mmorpg/shared";
import { createDungeonSim } from "./dungeonSims.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

const TICK_MS = SIM_DT * 1000;
const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const find = (id: string): PoiDef => POIS.find((p) => p.id === id)!;
const PILLARS = [0, 1, 2, 3].map((i) => find(`sight_ring_pillar_${i}`));
const VAULT = find("chest_ring_vault");
const TOWER_CHEST = find("chest_tower_top");

function setup(progress = new PlayerProgress()) {
  let now = 1_000_000;
  const sim = new WorldSim(heights, { spawns: [], now: () => now, rng: () => 0.5 });
  sim.addPlayer("a", { x: VAULT.x, z: VAULT.z + 3 }, progress);
  sim.takeInventoryUpdates();
  return { sim, progress, wait: (sec: number) => void (now += sec * 1000) };
}

/** 石柱の番号を順に触れて、最後の結果の ring を返す（柱のそばへ動かしてから触れる） */
function touch(sim: WorldSim, order: readonly number[]) {
  let last: unknown;
  for (const i of order) {
    sim.teleport("a", PILLARS[i]!.x, PILLARS[i]!.z - 1);
    const reply = sim.poiUse("a", PILLARS[i]!.id);
    last = reply && "result" in reply && reply.result.ok ? reply.result.ring : reply;
  }
  return last;
}

describe("古い石の環（server が判定する）", () => {
  it("正しい順に触れると開き、記録が保存され、地下の宝箱を取れる（1回だけ）", () => {
    const { sim, progress } = setup();
    // 開く前は、宝箱は取れない
    expect(sim.poiUse("a", VAULT.id)).toEqual({ result: { ok: false, poi: VAULT.id, reason: "locked" } });
    expect(touch(sim, RING_ORDER.slice(0, 3))).toEqual({ state: "progress", count: 3 });
    expect(progress.isRingSolved()).toBe(false);
    expect(touch(sim, RING_ORDER.slice(3))).toEqual({ state: "solved" });
    expect(progress.isRingSolved()).toBe(true);
    expect(progress.toSave().ringSolved).toBe(true);
    sim.teleport("a", VAULT.x, VAULT.z + 2);
    const open = sim.poiUse("a", VAULT.id);
    expect(open).toMatchObject({ result: { ok: true, kind: "chest", gold: VAULT.loot!.gold } });
    expect(progress.count("glow_moss")).toBe(3);
    expect(sim.poiUse("a", VAULT.id)).toEqual({ result: { ok: false, poi: VAULT.id, reason: "opened" } });
    expect(sim.takePoiUpdates().at(-1)![1]).toMatchObject({ ring: true });
  });

  it("順番を間違えると最初から。やり直して正しく触れれば開く", () => {
    const { sim, progress } = setup();
    const wrong = RING_ORDER[0] === 0 ? 1 : 0;
    expect(touch(sim, [RING_ORDER[0]!, RING_ORDER[1]!, wrong])).toEqual({ state: "wrong" });
    // 間違えた直後に続きの柱に触れても、前の続きにはならない
    expect(touch(sim, [RING_ORDER[2]!])).toEqual({ state: "wrong" });
    expect(progress.isRingSolved()).toBe(false);
    expect(touch(sim, RING_ORDER)).toEqual({ state: "solved" });
    expect(progress.isRingSolved()).toBe(true);
  });

  it("柱に触れずに長く放っておくと、途中までの順番は消える", () => {
    const { sim, wait } = setup();
    touch(sim, RING_ORDER.slice(0, 3));
    wait(RING_SEQ_TIMEOUT_SEC + 1);
    // 4本目に触れても、最初からなので間違い
    expect(touch(sim, [RING_ORDER[3]!])).toEqual({ state: "wrong" });
  });

  it("遠くからは触れず、解いた記録は保存データを読み直しても残る（古い版は解いていない）", () => {
    const { sim } = setup();
    sim.teleport("a", PILLARS[0]!.x + 100, PILLARS[0]!.z);
    expect(sim.poiUse("a", PILLARS[0]!.id)).toEqual({ result: { ok: false, poi: PILLARS[0]!.id, reason: "far" } });
    const solved = new PlayerProgress(migrateSave({ ...new PlayerProgress().toSave(), ringSolved: true })!);
    expect(solved.isRingSolved()).toBe(true);
    expect(new PlayerProgress(migrateSave({ ...new PlayerProgress().toSave(), version: 9, ringSolved: undefined })!).isRingSolved()).toBe(false);
  });
});

describe("見張り塔の宝箱", () => {
  it("頂上の宝箱は、近くにいれば1人1回開けられる", () => {
    const { sim, progress } = setup();
    sim.teleport("a", TOWER_CHEST.x, TOWER_CHEST.z);
    expect(sim.poiUse("a", TOWER_CHEST.id)).toMatchObject({ result: { ok: true, kind: "chest" } });
    expect(progress.count("potion")).toBe(3);
    expect(sim.poiUse("a", TOWER_CHEST.id)).toMatchObject({ result: { ok: false, reason: "opened" } });
  });
});

describe("草原の小さな洞穴（D5）", () => {
  it("入ったときから奥の宝箱を開けられ、ボスの記録は付かない。一度きり", () => {
    const D5 = DUNGEON_LAYOUTS.d5;
    const sim = createDungeonSim("d5", { spawns: [] });
    const progress = new PlayerProgress();
    expect(sim.cleared).toBe(true);
    sim.addPlayer("a", { x: D5.chest.x, z: D5.chest.z - 1 }, progress, "token-a");
    sim.tick(TICK_MS);
    const results = sim.takeChestResults();
    expect(results).toHaveLength(1);
    expect(results[0]![1].items.length).toBeGreaterThan(0);
    expect(progress.count("potion")).toBeGreaterThan(0);
    expect(progress.defeatedBosses()).toEqual([]);
    sim.tick(TICK_MS);
    expect(sim.takeChestResults()).toHaveLength(0);
    // 出口からも、奥の帰り道の光からも出られる
    sim.teleport("a", D5.bossExit.x, D5.bossExit.z);
    expect(sim.leaveCheck("a")).toBeNull();
  });
});
