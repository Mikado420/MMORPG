import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEIGHTMAP_SIZE,
  MAX_GEAR_BAG,
  POIS,
  SHARD_REWARDS,
  WIND_SHARDS,
  migrateSave,
  receptionistSpot,
  type ShardClaimResultMessage,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 風の欠片と隠し宝箱（H7）：拾った欠片は二度と出ない・ごほうびは1回だけ・保存に残る

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const CHEST = POIS.find((p) => p.kind === "chest" && p.id.startsWith("chest_734"))!;

function setup(at: { x: number; z: number }, progress = new PlayerProgress()) {
  const sim = new WorldSim(heights, { spawns: [] });
  sim.addPlayer("a", { x: at.x, z: at.z }, progress);
  return { sim, progress };
}

/** 欠片を n 個拾った人（受付のそばにいる） */
function collector(n: number, progress = new PlayerProgress()) {
  for (const s of WIND_SHARDS.slice(0, n)) progress.recordShard(s.id);
  return setup(receptionistSpot(), progress);
}

const ok = (r: ShardClaimResultMessage) => (r.ok ? r.reward : r.reason);

describe("風の欠片を拾う", () => {
  it("近くで拾うと数が増え、同じ欠片は二度と拾えない。保存にも残る", () => {
    const s = WIND_SHARDS[0]!;
    const { sim, progress } = setup({ x: s.x + 2, z: s.z });
    expect(sim.shardPick("a", s.id)).toMatchObject({ ok: true, count: 1 });
    expect(sim.shardPick("a", s.id)).toMatchObject({ ok: false, reason: "taken" });
    expect(progress.shardCount).toBe(1);
    const [, msg] = sim.takePoiUpdates()[0]!;
    expect(msg.shards).toEqual([s.id]);
    const loaded = new PlayerProgress(migrateSave(JSON.parse(JSON.stringify(progress.toSave())))!);
    expect(loaded.collectedShards()).toEqual([s.id]);
    expect(loaded.recordShard(s.id)).toBe(false);
  });

  it("遠い・知らない欠片は拾えない", () => {
    const s = WIND_SHARDS[0]!;
    const { sim, progress } = setup({ x: s.x + 40, z: s.z });
    expect(sim.shardPick("a", s.id)).toMatchObject({ ok: false, reason: "far" });
    expect(sim.shardPick("a", "shard_99")).toMatchObject({ ok: false, reason: "unknown" });
    expect(progress.shardCount).toBe(0);
  });
});

describe("風の欠片のごほうび", () => {
  it("10個で、お金とポーションを1回だけもらえる", () => {
    const { sim, progress } = collector(10);
    const r = sim.shardClaim("a");
    expect(r).toMatchObject({ ok: true, reward: 10, gold: SHARD_REWARDS[0]!.gold });
    expect(progress.gold).toBe(SHARD_REWARDS[0]!.gold);
    expect(progress.count("potion")).toBe(5);
    expect(ok(sim.shardClaim("a"))).toBe("none");
    expect(progress.gold).toBe(SHARD_REWARDS[0]!.gold);
  });

  it("10個に足りなければもらえない。受付から遠くてももらえない", () => {
    expect(ok(collector(9).sim.shardClaim("a"))).toBe("none");
    const spot = receptionistSpot();
    const far = setup({ x: spot.x + 40, z: spot.z }, collector(10).progress).sim;
    expect(ok(far.shardClaim("a"))).toBe("far");
  });

  it("20個で料理のレシピ、30個で翠風の外套を、それぞれ1回だけもらえる", () => {
    const { sim, progress } = collector(30);
    expect(ok(sim.shardClaim("a"))).toBe(10);
    expect(ok(sim.shardClaim("a"))).toBe(20);
    expect(progress.knownDishes()).toContain("wind_salad");
    expect(ok(sim.shardClaim("a"))).toBe(30);
    expect(progress.equipmentView().gear.filter((g) => g.id === "verdant_cloak")).toHaveLength(1);
    expect(ok(sim.shardClaim("a"))).toBe("none");
    expect(progress.equipmentView().gear.filter((g) => g.id === "verdant_cloak")).toHaveLength(1);
    // 保存して読み直しても、もう一度はもらえない
    const loaded = new PlayerProgress(migrateSave(JSON.parse(JSON.stringify(progress.toSave())))!);
    expect(loaded.claimedShardRewards()).toEqual([10, 20, 30]);
    expect(loaded.knownDishes()).toContain("wind_salad");
    expect(loaded.claimableShardReward()).toBeNull();
  });

  it("防具の袋がいっぱいなら外套は受け取れず、もらったことにもならない", () => {
    const progress = new PlayerProgress();
    for (let i = 0; i < MAX_GEAR_BAG; i++) progress.addGear({ id: "cloth_clothes", quality: 1, plus: 0 });
    const { sim } = collector(30, progress);
    sim.shardClaim("a");
    sim.shardClaim("a");
    expect(ok(sim.shardClaim("a"))).toBe("bag");
    expect(progress.claimedShardRewards()).toEqual([10, 20]);
  });
});

describe("隠し宝箱", () => {
  it("開けると中身をもらえて、地図にも出る。二度は開けられない", () => {
    const { sim, progress } = setup({ x: CHEST.x, z: CHEST.z });
    expect(progress.foundPlaces()).not.toContain(CHEST.id);
    const first = sim.poiUse("a", CHEST.id);
    expect(first && "result" in first && first.result.ok).toBe(true);
    expect(progress.gold).toBe(CHEST.loot!.gold);
    expect(progress.foundPlaces()).toContain(CHEST.id);
    expect(sim.takeSteleUpdates()[0]?.found).toContain(CHEST.id);
    const second = sim.poiUse("a", CHEST.id);
    expect(second && "result" in second && !second.result.ok && second.result.reason).toBe("opened");
    expect(progress.gold).toBe(CHEST.loot!.gold);
  });
});
