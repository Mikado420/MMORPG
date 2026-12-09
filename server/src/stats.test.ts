import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ATTACK_COOLDOWN,
  CRIT_BASE_MULT,
  HEIGHTMAP_SIZE,
  JOB_DEFS,
  NPCS,
  PLAZA_X,
  PLAZA_Z,
  SCARECROW_STATS,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  STARTER_STATS,
  STAT_CRIT_MAX,
  STAT_EVADE_MAX,
  calcDamage,
  newPlayerSave,
  statResetCost,
  type HitEvent,
  type JobId,
  type StatSave,
} from "@mmorpg/shared";
import type { EnemySim } from "./enemies.js";
import type { PlayerCombat } from "./playerCombat.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// ステータス：振る・振り直すのは server が決めて保存する。効果（攻撃・会心・回避・攻撃の速さ）も server で計算する

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const priest = NPCS.find((n) => n.role === "priest")!;
const PRIEST_SPOT = { x: PLAZA_X + priest.dx, z: PLAZA_Z + priest.dz + 1 };

function setup(level: number, gold = 0, spot = PRIEST_SPOT, job: JobId = "swordsman"): { sim: WorldSim; progress: PlayerProgress } {
  const save = newPlayerSave("テスト");
  save.job = job;
  save.jobs[job].level = level;
  save.gold = gold;
  const progress = new PlayerProgress(save);
  const sim = new WorldSim(heights, { spawns: [] });
  sim.addPlayer("a", spot, progress);
  sim.takeEquipmentUpdates();
  return { sim, progress };
}

/** かかしの前に立つ、ステータスを振った剣士 */
function scarecrowWorld(stats: Partial<StatSave>): { sim: WorldSim; combat: PlayerCombat; enemy: EnemySim } {
  const progress = new PlayerProgress(newPlayerSave("テスト"));
  progress.setStatsForTest(stats);
  const sim = new WorldSim(heights);
  sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, progress);
  const combat = (sim as unknown as { combat: PlayerCombat }).combat;
  return { sim, combat, enemy: sim.enemies.all().find((e) => e.kind === "scarecrow")! };
}

type HitFn = (id: string, sim: unknown, enemy: EnemySim, power: number) => void;

/** 剣士の攻撃を n 回かかしに当てて、当たった知らせを返す（かかしは毎回 HP を戻す） */
function hitMany(stats: Partial<StatSave>, n: number): HitEvent[] {
  const { sim, combat, enemy } = scarecrowWorld(stats);
  const me = sim.players.get("a")!;
  const hit = (combat as unknown as { hitEnemy: HitFn }).hitEnemy.bind(combat);
  for (let i = 0; i < n; i++) {
    enemy.hp = enemy.stats.maxHp;
    hit("a", me, enemy, 1);
  }
  return combat.takeHits().filter((h) => h.attackerId === "a");
}

describe("ステータスを振る・振り直す（server）", () => {
  it("残りのポイントの中で振れ、強さが変わり、装備の知らせで届く。ポイントが足りないと振れない", () => {
    const { sim, progress } = setup(5);
    expect(sim.statAlloc("a", { vit: 10, int: 2 })).toEqual({ ok: true, action: "alloc" });
    const view = sim.takeEquipmentUpdates().find(([id]) => id === "a")?.[1];
    expect(view?.stats).toEqual({ str: 0, dex: 0, agi: 0, int: 2, vit: 10 });
    const me = sim.players.get("a")!;
    expect(me.stats.maxHp).toBe(Math.round(JOB_DEFS.swordsman.stats.maxHp * (1 + 0.2 * 4 / 34) * 1.15));
    expect(me.hp).toBe(me.stats.maxHp);
    expect(sim.snapshot().find((p) => p.id === "a")!.maxMp).toBe(JOB_DEFS.swordsman.maxMp + 4);
    expect(sim.statAlloc("a", { str: 1 })).toEqual({ ok: false, action: "alloc", reason: "points" });
    expect(sim.statAlloc("a", { str: -1 })).toEqual({ ok: false, action: "alloc", reason: "invalid" });
    expect(progress.toSave().stats.swordsman).toEqual({ str: 0, dex: 0, agi: 0, int: 2, vit: 10 });
    // 職業ごとに別
    expect(progress.toSave().stats.mage).toEqual({ str: 0, dex: 0, agi: 0, int: 0, vit: 0 });
  });

  it("振り直しは神官の近くで、レベル×20G を払うと全部戻る。お金が足りない・遠い・振っていないとできない", () => {
    const cost = statResetCost(5);
    const poor = setup(5, cost - 1);
    poor.sim.statAlloc("a", { str: 3 });
    expect(poor.sim.statReset("a")).toMatchObject({ ok: false, reason: "gold" });

    const far = setup(5, cost, { x: PLAZA_X + 60, z: PLAZA_Z + 60 });
    far.sim.statAlloc("a", { str: 3 });
    expect(far.sim.statReset("a")).toMatchObject({ ok: false, reason: "far" });

    const { sim, progress } = setup(5, cost + 5);
    expect(sim.statReset("a")).toMatchObject({ ok: false, reason: "empty" });
    sim.statAlloc("a", { int: 12 });
    const me = sim.players.get("a")!;
    me.move.mp = 999;
    expect(sim.statReset("a")).toEqual({ ok: true, action: "reset", cost });
    expect(progress.gold).toBe(5);
    expect(progress.jobStatPoints()).toEqual({ str: 0, dex: 0, agi: 0, int: 0, vit: 0 });
    // 最大 MP が減ったぶん、今の MP も最大値まで下がる
    expect(me.move.mp).toBe(JOB_DEFS.swordsman.maxMp);
  });
});

describe("ステータスの効果（server）", () => {
  it("筋力で近接の攻撃が強くなる（レベルでは強くならない）", () => {
    const plain = hitMany({}, 1)[0]!;
    expect(plain.damage).toBe(calcDamage(STARTER_STATS.attack, "none", SCARECROW_STATS));
    const strong = hitMany({ str: 20 }, 1)[0]!;
    expect(strong.damage).toBe(calcDamage(STARTER_STATS.attack * 1.3, "none", SCARECROW_STATS));
  });

  it("会心は器用の会心率どおりに出て、ダメージが 1.5 倍。上限は 30%", () => {
    expect(hitMany({}, 300).some((h) => h.crit)).toBe(false);
    const n = 4000;
    const normal = calcDamage(STARTER_STATS.attack, "none", SCARECROW_STATS);
    for (const [dex, rate] of [[50, 0.15], [200, STAT_CRIT_MAX]] as const) {
      const hits = hitMany({ dex }, n);
      const crits = hits.filter((h) => h.crit);
      expect(crits.length / n).toBeGreaterThan(rate - 0.03);
      expect(crits.length / n).toBeLessThan(rate + 0.03);
      expect(crits[0]!.damage).toBe(Math.round(normal * CRIT_BASE_MULT));
      expect(hits.find((h) => !h.crit)!.damage).toBe(normal);
    }
  });

  it("回避は敏捷の回避率どおりに出て、ダメージが 0。上限は 20%", () => {
    const n = 4000;
    for (const [agi, rate] of [[0, 0], [50, 0.1], [200, STAT_EVADE_MAX]] as const) {
      const { sim, combat, enemy } = scarecrowWorld({ agi });
      const me = sim.players.get("a")!;
      enemy.stats = { ...enemy.stats, attack: 10 };
      let evaded = 0;
      for (let i = 0; i < n; i++) {
        me.hp = me.stats.maxHp;
        combat.enemyHit(enemy, "a", 1);
        if (me.hp === me.stats.maxHp) evaded++;
      }
      const events = combat.takeHits().filter((h) => h.evade);
      expect(events.length).toBe(evaded);
      expect(events.every((h) => h.damage === 0)).toBe(true);
      expect(Math.abs(evaded / n - rate)).toBeLessThan(0.03);
    }
  });

  it("敏捷で通常攻撃の待ち時間が短くなる（上限は 25%）", () => {
    const cooldown = (agi: number): number => {
      const { sim } = scarecrowWorld({ agi });
      sim.receiveInputs("a", [{ seq: 1, mx: 0, mz: 1, dodge: false, attack: true }]);
      sim.tick(SIM_DT * 1000);
      return sim.players.get("a")!.move.attackCooldownLeft;
    };
    const base = cooldown(0);
    expect(base).toBeGreaterThan(ATTACK_COOLDOWN * 0.8);
    expect(cooldown(20)).toBeCloseTo(base / 1.1, 5);
    expect(cooldown(200)).toBeCloseTo(base / 1.25, 5);
  });
});
