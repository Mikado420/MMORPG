import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BLESS_RESPAWN_SEC,
  BLESS_SEC,
  FISH_LATENCY_SLACK_SEC,
  FISH_RESPAWN_SEC,
  FISH_WINDOW_SEC,
  GATHER_RESPAWN_SEC,
  GATHER_SEC,
  HEIGHTMAP_SIZE,
  MINE_RESPAWN_SEC,
  MINE_SEC,
  POIS,
  POI_MIN_TIME_RATIO,
  POI_SERVER_RANGE,
  POI_SESSION_MAX_SEC,
  migrateSave,
  type PoiDef,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const find = (id: string): PoiDef => POIS.find((p) => p.id === id)!;
const HERB = find("gather_290_700");
const SALT = find("mine_45_320");
const FISH = find("fish_240_820");
const CHEST = find("chest_450_445");
const STATUE = POIS.find((p) => p.look === "statue")!;

/** 時計と乱数を手で動かせる部屋 */
function setup(progress = new PlayerProgress(), at: PoiDef = HERB, rngValue = 0.5) {
  let now = 1_000_000;
  let rng = rngValue;
  const sim = new WorldSim(heights, { spawns: [], now: () => now, rng: () => rng });
  sim.addPlayer("a", { x: at.x, z: at.z }, progress);
  sim.takeInventoryUpdates();
  return {
    sim,
    progress,
    wait: (sec: number) => void (now += sec * 1000),
    setRng: (v: number) => void (rng = v),
    clock: () => now,
  };
}

describe("採取・採掘（人ごとに復活する）", () => {
  it("始める→待ち時間のあとに終えると、決まったものが手に入り、持ち物の更新が出る", () => {
    const { sim, progress, wait } = setup();
    expect(sim.poiUse("a", HERB.id)).toEqual({ started: { ok: true, poi: HERB.id, kind: "gather", sec: GATHER_SEC, wait: 0 } });
    // 始めただけでは何も手に入らない
    expect(progress.count("herb")).toBe(0);
    wait(GATHER_SEC + 0.1);
    // rng 0.5：3〜5 個のまんなか
    expect(sim.poiFinish("a")).toEqual({ ok: true, poi: HERB.id, kind: "gather", items: [{ item: "herb", count: 4 }], gold: 0 });
    expect(progress.count("herb")).toBe(4);
    expect(sim.takeInventoryUpdates().map(([id]) => id)).toEqual(["a"]);
    expect(sim.takePoiUpdates()).toEqual([["a", { type: "poi", opened: [], cooldowns: { [HERB.id]: GATHER_RESPAWN_SEC }, bless: 0, shards: [], shardRewards: [], ring: false }]]);
  });

  it("取ったあと、その人には復活するまで採れない。時間が過ぎればまた採れる", () => {
    const { sim, progress, wait } = setup();
    sim.poiUse("a", HERB.id);
    wait(GATHER_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: true });
    expect(sim.poiUse("a", HERB.id)).toEqual({ result: { ok: false, poi: HERB.id, reason: "cooldown" } });
    wait(GATHER_RESPAWN_SEC - 1);
    expect(sim.poiUse("a", HERB.id)).toMatchObject({ result: { ok: false, reason: "cooldown" } });
    wait(2);
    expect(sim.poiUse("a", HERB.id)).toMatchObject({ started: { ok: true } });
    wait(GATHER_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: true });
    expect(progress.count("herb")).toBe(8);
  });

  it("ポイントは人ごとに復活する：1人が採っても、もう1人は採れる", () => {
    const { sim, wait } = setup();
    sim.addPlayer("b", { x: HERB.x + 1, z: HERB.z });
    sim.poiUse("a", HERB.id);
    wait(GATHER_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: true });
    expect(sim.poiUse("a", HERB.id)).toMatchObject({ result: { reason: "cooldown" } });
    // b はまだ採れる
    expect(sim.poiUse("b", HERB.id)).toMatchObject({ started: { ok: true } });
    wait(GATHER_SEC);
    expect(sim.poiFinish("b")).toMatchObject({ ok: true, items: [{ item: "herb" }] });
    expect(sim.progressOf("b")!.count("herb")).toBe(4);
  });

  it("採掘は採取より時間がかかり、復活も遅い", () => {
    const { sim, progress, wait } = setup(undefined, SALT);
    expect(sim.poiUse("a", SALT.id)).toMatchObject({ started: { kind: "mine", sec: MINE_SEC } });
    wait(MINE_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: true, kind: "mine" });
    expect(progress.count("rock_salt")).toBe(3);
    expect(progress.cooldownLeft(SALT.id, 1_000_000 + MINE_SEC * 1000)).toBe(MINE_RESPAWN_SEC);
  });

  it("早すぎる終了・長すぎる放置・始めていない終了は、何も手に入らない（待ち時間もつかない）", () => {
    const { sim, progress, wait } = setup();
    sim.poiUse("a", HERB.id);
    wait(GATHER_SEC * POI_MIN_TIME_RATIO - 0.1);
    expect(sim.poiFinish("a")).toMatchObject({ ok: false, reason: "too_fast" });
    // 取り消されている：続けて終えても何も出ない
    expect(sim.poiFinish("a")).toMatchObject({ ok: false, reason: "no_session" });
    sim.poiUse("a", HERB.id);
    wait(POI_SESSION_MAX_SEC + 1);
    expect(sim.poiFinish("a")).toMatchObject({ ok: false, reason: "expired" });
    expect(sim.poiFinish("a")).toMatchObject({ ok: false, reason: "no_session" });
    expect(progress.count("herb")).toBe(0);
    expect(progress.cooldownLeft(HERB.id, 1_000_000)).toBe(0);
    // 失敗のあとも、またやり直せる
    expect(sim.poiUse("a", HERB.id)).toMatchObject({ started: { ok: true } });
  });

  it("遠い・知らない場所・離れた・倒れているときは使えない", () => {
    const { sim, wait } = setup();
    expect(sim.poiUse("a", "nothing_1_1")).toMatchObject({ result: { ok: false, reason: "unknown" } });
    expect(sim.poiUse("a", { x: 1 })).toMatchObject({ result: { ok: false, reason: "unknown" } });
    sim.teleport("a", HERB.x + POI_SERVER_RANGE + 0.5, HERB.z);
    expect(sim.poiUse("a", HERB.id)).toMatchObject({ result: { ok: false, reason: "far" } });
    sim.teleport("a", HERB.x + POI_SERVER_RANGE - 0.5, HERB.z);
    expect(sim.poiUse("a", HERB.id)).toMatchObject({ started: { ok: true } });
    // 始めたあとに離れたら、終えられない
    sim.teleport("a", HERB.x + 30, HERB.z);
    wait(GATHER_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: false, reason: "far" });
    sim.teleport("a", HERB.x, HERB.z);
    sim.setHp("a", 0);
    expect(sim.poiUse("a", HERB.id)).toMatchObject({ result: { ok: false, reason: "dead" } });
    expect(sim.poiUse("zzz", HERB.id)).toBeNull();
    expect(sim.poiFinish("zzz")).toBeNull();
  });

  it("聖域の祭壇に触れると、守護神が眠っていると出る（D4 までの仮）", () => {
    const altar = POIS.find((p) => p.look === "altar")!;
    const { sim } = setup(new PlayerProgress(), altar);
    expect(sim.poiUse("a", altar.id)).toMatchObject({ result: { ok: false, reason: "sleeping" } });
  });

  it("眺めるだけの見どころは何も起きない。別の場所を使うと、前の続きは捨てられる", () => {
    const { sim, wait } = setup();
    const wreck = POIS.find((p) => p.look === "wreck")!;
    sim.teleport("a", wreck.x, wreck.z);
    expect(sim.poiUse("a", wreck.id)).toMatchObject({ result: { ok: false, reason: "nothing" } });
    sim.teleport("a", HERB.x, HERB.z);
    sim.poiUse("a", HERB.id);
    sim.poiUse("a", "nothing_1_1");
    wait(GATHER_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: false, reason: "no_session" });
  });

  it("退室・石碑での移動で、途中の作業は消える", () => {
    const { sim, wait } = setup();
    sim.poiUse("a", HERB.id);
    sim.removePlayer("a");
    sim.addPlayer("a", { x: HERB.x, z: HERB.z });
    wait(GATHER_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: false, reason: "no_session" });
  });
});

describe("釣り（合図が出た瞬間に押す）", () => {
  // rng 0 → 待ち時間は最短、魚はレイクトラウト（rng が 0 のとき）
  const start = (rng = 0) => {
    const ctx = setup(undefined, FISH, rng);
    const r = ctx.sim.poiUse("a", FISH.id);
    expect(r).toMatchObject({ started: { ok: true, kind: "fish" } });
    const wait = r && "started" in r && r.started.ok ? r.started.wait : -1;
    return { ...ctx, signal: wait };
  };

  it("合図のあとに押すと魚が手に入り、短い待ち時間がつく", () => {
    const { sim, progress, wait, signal } = start();
    expect(signal).toBe(2);
    wait(signal + 0.3);
    expect(sim.poiFinish("a")).toEqual({ ok: true, poi: FISH.id, kind: "fish", items: [{ item: "fish_big", count: 1 }], gold: 0 });
    expect(progress.count("fish_big")).toBe(1);
    expect(progress.cooldownLeft(FISH.id, 1_000_000 + (signal + 0.3) * 1000)).toBe(FISH_RESPAWN_SEC);
  });

  it("合図の前に押す・合図から遅すぎると、釣れない（待ち時間はつかない）", () => {
    const early = start();
    early.wait(early.signal - 0.2);
    expect(early.sim.poiFinish("a")).toMatchObject({ ok: false, reason: "early" });
    expect(early.progress.count("fish_big")).toBe(0);
    expect(early.progress.cooldownLeft(FISH.id, early.clock())).toBe(0);

    const late = start();
    late.wait(late.signal + FISH_WINDOW_SEC + FISH_LATENCY_SLACK_SEC + 0.1);
    expect(late.sim.poiFinish("a")).toMatchObject({ ok: false, reason: "missed" });
    expect(late.progress.count("fish_big")).toBe(0);
  });

  it("ぎりぎりの時間でも、通信のずれのぶんは釣れる", () => {
    const { sim, wait, signal } = start();
    wait(signal + FISH_WINDOW_SEC + FISH_LATENCY_SLACK_SEC);
    expect(sim.poiFinish("a")).toMatchObject({ ok: true });
  });

  it("魚の種類は乱数で決まる", () => {
    const { sim, wait, signal } = start(0.99);
    wait(signal + 0.2);
    expect(sim.poiFinish("a")).toMatchObject({ ok: true, items: [{ item: "fish_small" }] });
  });
});

describe("宝箱（一度開けたら、その人には二度と出ない）", () => {
  it("開けると決まった中身とゴールドが手に入る。もう一度は開けられない", () => {
    const { sim, progress } = setup(undefined, CHEST);
    expect(sim.poiUse("a", CHEST.id)).toEqual({
      result: { ok: true, poi: CHEST.id, kind: "chest", items: [{ item: "potion", count: 2 }], gold: 120 },
    });
    expect(progress.gold).toBe(120);
    expect(progress.count("potion")).toBe(2);
    expect(sim.takeInventoryUpdates().map(([id]) => id)).toEqual(["a"]);
    expect(sim.takePoiUpdates()[0]![1].opened).toEqual([CHEST.id]);
    expect(sim.poiUse("a", CHEST.id)).toEqual({ result: { ok: false, poi: CHEST.id, reason: "opened" } });
    expect(progress.gold).toBe(120);
    expect(progress.count("potion")).toBe(2);
  });

  it("人ごとに記録される：1人が開けても、もう1人は開けられる", () => {
    const { sim } = setup(undefined, CHEST);
    sim.addPlayer("b", { x: CHEST.x, z: CHEST.z });
    sim.poiUse("a", CHEST.id);
    expect(sim.poiUse("b", CHEST.id)).toMatchObject({ result: { ok: true, gold: 120 } });
    expect(sim.progressOf("b")!.gold).toBe(120);
  });

  it("遠いと開けられず、開けたことにもならない。保存して読み直しても開けたまま", () => {
    const { sim, progress } = setup(undefined, CHEST);
    sim.teleport("a", CHEST.x + 50, CHEST.z);
    expect(sim.poiUse("a", CHEST.id)).toMatchObject({ result: { ok: false, reason: "far" } });
    expect(progress.hasOpened(CHEST.id)).toBe(false);
    sim.teleport("a", CHEST.x, CHEST.z);
    sim.poiUse("a", CHEST.id);
    const loaded = new PlayerProgress(migrateSave(JSON.parse(JSON.stringify(progress.toSave())))!);
    expect(loaded.hasOpened(CHEST.id)).toBe(true);
    expect(loaded.gold).toBe(120);
    // 入り直した部屋でも、もう開けられない
    const again = setup(loaded, CHEST);
    expect(again.sim.poiUse("a", CHEST.id)).toMatchObject({ result: { ok: false, reason: "opened" } });
  });

  it("持ちきれないぶん・ゴールドの上限は、あふれても壊れない", () => {
    const p = new PlayerProgress();
    p.addGold(999_990);
    const { sim } = setup(p, CHEST);
    sim.poiUse("a", CHEST.id);
    expect(p.gold).toBe(999_999);
  });
});

describe("待ち時間の保存（再接続しても残る）", () => {
  it("採った場所の待ち時間は保存され、読み直したあとも残る。過ぎれば採れる", () => {
    const first = setup();
    first.sim.poiUse("a", HERB.id);
    first.wait(GATHER_SEC);
    first.sim.poiFinish("a");
    const saved = JSON.parse(JSON.stringify(first.progress.toSave()));
    expect(saved.cooldowns[HERB.id]).toBe(first.clock() + GATHER_RESPAWN_SEC * 1000);
    // 同じ時計の続きで、入り直した
    const later = setup(new PlayerProgress(migrateSave(saved)!));
    expect(later.progress.cooldownLeft(HERB.id, 1_000_000 + GATHER_SEC * 1000)).toBe(GATHER_RESPAWN_SEC);
    expect(later.sim.poiUse("a", HERB.id)).toMatchObject({ result: { reason: "cooldown" } });
  });
});

describe("女神像の祈り", () => {
  it("祈ると短い時間の強化がつき、すぐにはもう祈れない。時間がたてば強化は消える", () => {
    const { sim, wait } = setup(undefined, STATUE);
    expect(sim.poiUse("a", STATUE.id)).toEqual({ result: { ok: true, poi: STATUE.id, kind: "sight", items: [], gold: 0, bless: BLESS_SEC } });
    expect(sim.takePoiUpdates()[0]![1].bless).toBe(BLESS_SEC);
    expect(sim.poiUse("a", STATUE.id)).toMatchObject({ result: { ok: false, reason: "cooldown" } });
    // 時間とともに減る
    for (let i = 0; i < 30; i++) sim.tick(1000);
    sim.takeHits();
    wait(30_000 / 1000);
    expect(sim.progressOf("a")!.cooldownLeft(STATUE.id, 1_000_000 + 30_000)).toBe(BLESS_RESPAWN_SEC - 30);
    // 強化は保存されない（入り直すと消える）
    expect(sim.progressOf("a")!.toSave()).not.toHaveProperty("bless");
  });

  it("強化の残り時間は、入り直したときの記録に出る（0 のまま）", () => {
    const { sim } = setup(undefined, STATUE);
    sim.takePoiUpdates();
    sim.poiUse("a", STATUE.id);
    for (let i = 0; i < 60; i++) sim.tick(1000);
    sim.poiUse("a", STATUE.id);
    expect(sim.takePoiUpdates()[0]![1].bless).toBe(BLESS_SEC - 60);
    for (let i = 0; i < 70; i++) sim.tick(1000);
    sim.removePlayer("a");
    sim.addPlayer("a", { x: STATUE.x, z: STATUE.z }, new PlayerProgress());
    expect(sim.takePoiUpdates()[0]![1].bless).toBe(0);
  });
});
