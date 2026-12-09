import { describe, expect, it } from "vitest";
import {
  CAVE_CHEST_X,
  CAVE_CHEST_Z,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_RECIPE_BOOKS,
  ENEMY_DEFS,
  SIM_DT,
  caveScale,
  enemyStats,
  type EnemyCamp,
  expandCamps,
} from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import { PlayerProgress } from "./playerProgress.js";

const TICK_MS = SIM_DT * 1000;

/** 洞窟の入口の広間（敵はいない） */
const HALL = { x: 0, z: 0 };

function makeCave(camps?: EnemyCamp[], rng: () => number = () => 0.5): CaveSim {
  return new CaveSim(camps ? { spawns: expandCamps(camps), rng } : { rng });
}

const runFor = (sim: CaveSim, sec: number, until: () => boolean = () => false): void => {
  for (let i = 0; i < sec / SIM_DT && !until(); i++) sim.tick(TICK_MS);
};

describe("人数による強さの変化", () => {
  it("人が入るたびに敵の HP と攻撃力が上がり、出ると戻る。減っていた HP は割合を保つ", () => {
    const sim = makeCave();
    const chief = sim.enemies.all().find((e) => e.kind === "goblin_chief")!;
    const base = enemyStats("goblin_chief", chief.level);
    sim.addPlayer("a", HALL);
    expect(chief.stats.maxHp).toBe(base.maxHp);
    expect(chief.stats.attack).toBe(base.attack);
    // 半分まで減らしてから2人目が入る
    chief.hp = Math.round(chief.stats.maxHp / 2);
    sim.addPlayer("b", HALL);
    const two = caveScale(2);
    expect(chief.stats.maxHp).toBe(Math.round(base.maxHp * two.hp));
    expect(chief.stats.attack).toBe(Math.round(base.attack * two.attack));
    expect(chief.hp / chief.stats.maxHp).toBeCloseTo(0.5, 2);
    for (const e of sim.enemies.all()) expect(e.stats.maxHp).toBeGreaterThan(enemyStats(e.kind, e.level).maxHp);
    sim.removePlayer("b");
    expect(chief.stats.maxHp).toBe(base.maxHp);
  });
});

describe("洞窟の敵", () => {
  it("倒された敵は戻ってこない", () => {
    const sim = makeCave([{ kind: "goblin", level: 8, x: 0, z: 30, count: 1, spread: 0 }]);
    sim.addPlayer("a", HALL);
    const g = sim.enemies.all()[0]!;
    sim.enemies.damage(g, 10_000, "a");
    runFor(sim, ENEMY_DEFS.goblin.respawnSec + 5);
    expect(g.hp).toBe(0);
    expect(sim.enemies.all()).toHaveLength(1);
  });

  it("弓兵は離れた所から矢を放ち、当たると HP が減る。近づかれると下がる", () => {
    const sim = makeCave([{ kind: "goblin_archer", level: 9, x: 0, z: 30, count: 1, spread: 0, facing: Math.PI }]);
    sim.addPlayer("a", { x: 0, z: 22 });
    const archer = sim.enemies.all()[0]!;
    runFor(sim, 5, () => sim.snapshot()[0]!.hp < sim.snapshot()[0]!.maxHp);
    expect(sim.snapshot()[0]!.hp).toBeLessThan(sim.snapshot()[0]!.maxHp);
    // 矢は撃った場所から飛んだ（弓兵は近づいていない）
    expect(Math.hypot(archer.x - 0, archer.z - 22)).toBeGreaterThan(4);
    // すぐそばまで近づくと、下がって間をとる
    sim.teleport("a", archer.x, archer.z - 2);
    const before = Math.hypot(archer.x - sim.snapshot()[0]!.x, archer.z - sim.snapshot()[0]!.z);
    archer.state = "chase";
    runFor(sim, 0.5);
    const after = Math.hypot(archer.x - sim.snapshot()[0]!.x, archer.z - sim.snapshot()[0]!.z);
    expect(after).toBeGreaterThan(before);
  });

  it("呪術師は傷ついた仲間を回復する（回復の知らせが届く）", () => {
    const sim = makeCave([
      { kind: "goblin", level: 9, x: 0, z: 30, count: 1, spread: 0, group: 1 },
      { kind: "goblin_shaman", level: 9, x: 4, z: 33, count: 1, spread: 0, group: 1 },
    ]);
    sim.addPlayer("a", { x: 0, z: 24 });
    const g = sim.enemies.all().find((e) => e.kind === "goblin")!;
    sim.enemies.damage(g, Math.round(g.stats.maxHp / 2), "a");
    const hurt = g.hp;
    let healed = false;
    runFor(sim, 4, () => (healed = sim.takeHits().some((h) => h.heal && h.targetId === g.id)));
    expect(healed).toBe(true);
    expect(g.hp).toBeGreaterThan(hurt);
  });

  it("ゴブリンロードは戦っていると手下を呼び、HP が半分を切ると激昂する", () => {
    const sim = makeCave([{ kind: "goblin_chief", level: 14, x: 0, z: 128, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: 0, z: 122 });
    const chief = sim.enemies.all()[0]!;
    // 気づいて戦い始め、しばらくすると手下を呼ぶ
    runFor(sim, ENEMY_DEFS.goblin_chief.summon!.everySec, () => sim.enemies.all().length > 1);
    const adds = sim.enemies.all().filter((e) => e.summoned);
    expect(adds.length).toBe(ENEMY_DEFS.goblin_chief.summon!.count);
    expect(adds.every((e) => e.kind === "goblin")).toBe(true);
    expect(sim.enemySnapshot().find((e) => e.id === chief.id)!.rage).toBe(0);
    // HP が半分を切ると激昂し、構えが短くなる
    sim.enemies.damage(chief, Math.ceil(chief.stats.maxHp * 0.55), "a");
    expect(chief.enraged).toBe(true);
    expect(chief.def.windupSec).toBeLessThan(ENEMY_DEFS.goblin_chief.windupSec);
    expect(sim.enemySnapshot().find((e) => e.id === chief.id)!.rage).toBe(1);
    // 呼んだ手下は上限まで
    expect(sim.enemies.all().filter((e) => e.summoned && e.hp > 0).length).toBeLessThanOrEqual(ENEMY_DEFS.goblin_chief.summon!.max);
    // 倒された手下は、しばらくして一覧から消える
    for (const e of sim.enemies.all().filter((e) => e.summoned)) sim.enemies.damage(e, 10_000, "a");
    runFor(sim, 4);
    expect(sim.enemies.all().some((e) => e.summoned && e.hp <= 0)).toBe(false);
  });
});

describe("ゴブリンロードを倒したあと", () => {
  it("宝箱はゴブリンロードを倒すまで開かず、倒すと1人1回だけ素材とレシピ書が入る", () => {
    const sim = makeCave();
    const progress = new PlayerProgress();
    sim.addPlayer("a", { x: CAVE_CHEST_X, z: CAVE_CHEST_Z - 1 }, progress, "token-a");
    // ゴブリンロードの広間の敵が来ないよう、ゴブリンロード以外は先に倒しておく
    for (const e of sim.enemies.all()) if (e.kind !== "goblin_chief") sim.enemies.damage(e, 100_000, "a");
    sim.tick(TICK_MS);
    expect(sim.cleared).toBe(false);
    expect(sim.takeChestResults()).toEqual([]);
    const chief = sim.enemies.all().find((e) => e.kind === "goblin_chief")!;
    sim.enemies.damage(chief, 100_000, "a");
    sim.tick(TICK_MS);
    sim.tick(TICK_MS);
    expect(sim.cleared).toBe(true);
    const results = sim.takeChestResults();
    expect(results).toHaveLength(1);
    const [id, chest] = results[0]!;
    expect(id).toBe("a");
    expect(chest.items.length).toBeGreaterThan(0);
    expect(chest.recipe).toBe(CAVE_RECIPE_BOOKS[0]);
    expect(progress.count("chief_horn")).toBeGreaterThan(0);
    expect(progress.knownRecipes()).toContain(CAVE_RECIPE_BOOKS[0]);
    expect(sim.takeStatusUpdates()).toContainEqual(["a", { type: "cave", cleared: true, opened: true, bosses: ["d1"] }]);
    // ゴブリンロードを倒した記録が残る
    expect(progress.defeatedBosses()).toEqual(["d1"]);
    expect(progress.toSave().bosses).toEqual(["d1"]);
    // 入り直しても、同じ人はもう開けられない
    sim.removePlayer("a");
    sim.addPlayer("a2", { x: CAVE_CHEST_X, z: CAVE_CHEST_Z - 1 }, progress, "token-a");
    runFor(sim, 0.5);
    expect(sim.takeChestResults()).toEqual([]);
    // 帰り道の光から外に出られる
    expect(sim.leaveCheck("a2")).toBe("far");
    sim.teleport("a2", 7, 136);
    expect(sim.leaveCheck("a2")).toBeNull();
  });

  it("2回目にクリアすると、次のレシピ書を覚える", () => {
    const progress = new PlayerProgress();
    for (const expected of CAVE_RECIPE_BOOKS) {
      const sim = makeCave();
      sim.addPlayer("a", { x: CAVE_CHEST_X, z: CAVE_CHEST_Z - 1 }, progress, "token-a");
      for (const e of sim.enemies.all()) sim.enemies.damage(e, 100_000, "a");
      runFor(sim, 0.2);
      expect(sim.takeChestResults()[0]![1].recipe).toBe(expected);
    }
  });
});

describe("出口", () => {
  it("入口の広間の出口のそばでだけ出られる。倒れているときは出られない", () => {
    const sim = makeCave();
    sim.addPlayer("a", HALL);
    expect(sim.leaveCheck("a")).toBe("far");
    sim.teleport("a", CAVE_EXIT_X, CAVE_EXIT_Z + 1);
    expect(sim.leaveCheck("a")).toBeNull();
    sim.setHp("a", 0);
    expect(sim.leaveCheck("a")).toBe("dead");
    expect(sim.leaveCheck("nobody")).toBe("dead");
  });
});
