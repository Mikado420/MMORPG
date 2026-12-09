import { describe, expect, it } from "vitest";
import { DUNGEON_LAYOUTS, ENEMY_DEFS, SIM_DT, expandCamps, newPlayerSave, type EnemyCamp } from "@mmorpg/shared";
import { createDungeonSim } from "./dungeonSims.js";
import { PlayerProgress } from "./playerProgress.js";
import { RootSim } from "./rootSim.js";

const TICK_MS = SIM_DT * 1000;
const D3 = DUNGEON_LAYOUTS.d3;
const KING: EnemyCamp = { kind: "mushroom_king", level: 29, x: 0, z: 142, count: 1, spread: 0, facing: Math.PI };
const SUMMON = ENEMY_DEFS.mushroom_king.summon!;

/** いつも同じ並びになる乱数 */
function seeded(seed = 7): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

function makeRoot(camps: EnemyCamp[] = [KING], rng: () => number = seeded()): RootSim {
  return new RootSim({ spawns: expandCamps(camps), rng });
}

const runFor = (sim: RootSim, sec: number, until: () => boolean = () => false): void => {
  for (let i = 0; i < sec / SIM_DT && !until(); i++) sim.tick(TICK_MS);
};

const me = (sim: RootSim, id = "a") => sim.snapshot().find((p) => p.id === id)!;
const kingOf = (sim: RootSim) => sim.enemies.all().find((e) => e.kind === "mushroom_king")!;
const clonesOf = (sim: RootSim) => sim.enemies.all().filter((e) => e.kind === "king_clone");

/** 動かず攻撃もしない王にする（技だけを見る）。HP はたっぷり残す */
function calmKing(sim: RootSim): void {
  const k = kingOf(sim);
  k.def = { ...k.def, chaseSpeed: 0, attackRange: -100 };
}

describe("D3 の部屋", () => {
  it("D3 の洞窟の番号からは、根の迷宮の計算が作られ、入口の間に立つ", () => {
    const sim = createDungeonSim("d3");
    expect(sim).toBeInstanceOf(RootSim);
    sim.addPlayer("a");
    const p = sim.snapshot()[0]!;
    expect(Math.hypot(p.x - D3.start.x, p.z - D3.start.z)).toBeLessThanOrEqual(D3.start.radius + 0.01);
    expect(sim.enemies.all().some((e) => e.kind === "treant")).toBe(true);
    expect(sim.takeStatusUpdates()).toEqual([["a", { type: "cave", cleared: false, opened: false, traps: [] }]]);
  });
});

describe("マッシドキングの分身", () => {
  it("戦っているあいだ分身を呼ぶ。分身は王と同じ相手を狙い、生きている分身は決まった数まで", () => {
    const sim = makeRoot();
    calmKing(sim);
    sim.addPlayer("a", { x: 0, z: 132 });
    expect(clonesOf(sim)).toEqual([]);
    runFor(sim, SUMMON.everySec, () => clonesOf(sim).length > 0);
    const first = clonesOf(sim);
    expect(first.length).toBe(SUMMON.count);
    for (const c of first) {
      expect(c.summoned).toBe(true);
      expect(c.targetId).toBe("a");
      expect(Math.hypot(c.x - kingOf(sim).x, c.z - kingOf(sim).z)).toBeLessThan(6);
    }
    // 呼び続けても、生きている分身は上限まで
    runFor(sim, SUMMON.everySec * 4);
    expect(clonesOf(sim).filter((c) => c.hp > 0).length).toBeLessThanOrEqual(SUMMON.max);
    expect(sim.cleared).toBe(false);
  });

  it("分身を倒してもクリアにならず、ポイズンスポアが残る。HP が半分になると、すぐに分身を呼ぶ", () => {
    const sim = makeRoot();
    calmKing(sim);
    sim.addPlayer("a", { x: 0, z: 132 });
    runFor(sim, SUMMON.everySec, () => clonesOf(sim).length > 0);
    const clouds = sim.enemies.spores.count;
    for (const c of clonesOf(sim)) sim.enemies.damage(c, 100_000, "a");
    expect(sim.enemies.spores.count).toBe(clouds + SUMMON.count);
    runFor(sim, 4);
    expect(sim.cleared).toBe(false);
    const k = kingOf(sim);
    const before = clonesOf(sim).filter((c) => c.hp > 0).length;
    sim.enemies.damage(k, Math.ceil(k.stats.maxHp * 0.55), "a");
    expect(k.enraged).toBe(true);
    expect(clonesOf(sim).filter((c) => c.hp > 0).length).toBe(before + SUMMON.count);
  });

  it("王が倒れると、残った分身も消える", () => {
    const sim = makeRoot();
    calmKing(sim);
    sim.addPlayer("a", { x: 0, z: 132 });
    runFor(sim, SUMMON.everySec, () => clonesOf(sim).length > 0);
    expect(clonesOf(sim).some((c) => c.hp > 0)).toBe(true);
    sim.enemies.damage(kingOf(sim), 100_000, "a");
    runFor(sim, 0.2);
    expect(sim.cleared).toBe(true);
    expect(clonesOf(sim).every((c) => c.hp <= 0)).toBe(true);
    runFor(sim, 4);
    expect(clonesOf(sim)).toEqual([]);
  });
});

describe("マッシドキングの胞子撒き", () => {
  it("足元とまわりに胞子の印が出て、少したつと作動し、上にいる人は傷つき毒になり、胞子の雲が残る", () => {
    const sim = makeRoot();
    calmKing(sim);
    sim.addPlayer("a", { x: 0, z: 132 });
    sim.takeStatusUpdates();
    let traps: number[] = [];
    runFor(sim, ENEMY_DEFS.mushroom_king.traps!.everySec, () => {
      const s = sim.takeStatusUpdates().find(([id]) => id === "a");
      if (s) traps = s[1].traps ?? [];
      return traps.length > 0;
    });
    // 足元と、まわりの広い範囲に出る（まだ当たらない）
    expect(traps.length / 2).toBeGreaterThanOrEqual(3);
    expect(Math.hypot(traps[0]! - 0, traps[1]! - 132)).toBeLessThan(0.01);
    expect(me(sim).hp).toBe(me(sim).maxHp);
    expect(me(sim).poison ?? 0).toBe(0);
    runFor(sim, ENEMY_DEFS.mushroom_king.traps!.delaySec + 0.2);
    expect(me(sim).hp).toBeLessThan(me(sim).maxHp);
    expect(me(sim).poison).toBeGreaterThan(0);
    expect(sim.enemies.spores.count).toBe(traps.length / 2);
    expect(sim.takeStatusUpdates().find(([id]) => id === "a")![1].traps).toEqual([]);
  });
});

describe("中ボスを倒した記録", () => {
  it("マッシドキングを倒すと、その場にいた全員に記録が残り、様子に記録が付く。宝箱から素材とレシピ書が入る", () => {
    const sim = makeRoot();
    const saveA = newPlayerSave("a");
    saveA.bosses = ["d1", "d2"];
    const a = new PlayerProgress(saveA);
    const b = new PlayerProgress();
    sim.addPlayer("a", { x: D3.chest.x, z: D3.chest.z - 1 }, a, "token-a");
    sim.addPlayer("b", D3.start, b, "token-b");
    sim.takeStatusUpdates();
    expect(a.defeatedBosses()).toEqual(["d1", "d2"]);
    sim.enemies.damage(kingOf(sim), 100_000, "a");
    runFor(sim, 0.2);
    expect(sim.cleared).toBe(true);
    expect(a.defeatedBosses()).toEqual(["d1", "d2", "d3"]);
    expect(b.defeatedBosses()).toEqual(["d3"]);
    expect(a.dirty && b.dirty).toBe(true);
    expect(a.toSave().bosses).toEqual(["d1", "d2", "d3"]);
    const status = new Map(sim.takeStatusUpdates());
    expect(status.get("a")!.bosses).toEqual(["d1", "d2", "d3"]);
    expect(status.get("b")!.bosses).toEqual(["d3"]);
    const [, chest] = sim.takeChestResults()[0]!;
    expect(chest.recipe).toBe(D3.recipeBooks[0]);
    expect(a.count("king_spore")).toBeGreaterThan(0);
    // 帰り道の光から出られる
    sim.teleport("a", D3.bossExit.x, D3.bossExit.z);
    expect(sim.leaveCheck("a")).toBeNull();
  });

  it("倒したあとに入ってきた人は、宝箱を開けると記録が残る", () => {
    const sim = makeRoot();
    sim.addPlayer("a", D3.start);
    sim.enemies.damage(kingOf(sim), 100_000, "a");
    runFor(sim, 0.2);
    const late = new PlayerProgress();
    sim.addPlayer("late", D3.start, late, "token-late");
    runFor(sim, 0.2);
    expect(late.defeatedBosses()).toEqual([]);
    sim.teleport("late", D3.chest.x, D3.chest.z - 1);
    runFor(sim, 0.2);
    expect(late.defeatedBosses()).toEqual(["d3"]);
  });
});
