import { describe, expect, it } from "vitest";
import {
  DUNGEON_LAYOUTS,
  ENEMY_DEFS,
  RUIN_CORRIDORS,
  RUIN_DOORS,
  RUIN_SWITCHES,
  SIM_DT,
  expandCamps,
  type CaveStatusMessage,
  type EnemyCamp,
  isRecipeForJob,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { RuinSim } from "./ruinSim.js";

const TICK_MS = SIM_DT * 1000;
const D2 = DUNGEON_LAYOUTS.d2;
const GUARDIAN: EnemyCamp = { kind: "ruin_guardian", level: 21, x: 0, z: 132, count: 1, spread: 0, facing: Math.PI };

function makeRuin(camps: EnemyCamp[] = [], rng: () => number = () => 0.5): RuinSim {
  return new RuinSim({ spawns: expandCamps(camps), rng });
}

const runFor = (sim: RuinSim, sec: number, until: () => boolean = () => false): void => {
  for (let i = 0; i < sec / SIM_DT && !until(); i++) sim.tick(TICK_MS);
};

/** その人を (mx, mz) の向きへ sec 秒歩かせる（attack なら、毎回攻撃もする） */
function walk(sim: RuinSim, id: string, mx: number, mz: number, sec: number, attack = false): void {
  let seq = (sim as unknown as { players: Map<string, { lastSeq: number }> }).players.get(id)!.lastSeq;
  for (let i = 0; i < sec / SIM_DT; i++) {
    sim.receiveInputs(id, [{ seq: ++seq, mx, mz, dodge: false, ...(attack ? { attack: true } : {}) }]);
    sim.tick(TICK_MS);
  }
}

const me = (sim: RuinSim, id = "a") => sim.snapshot().find((p) => p.id === id)!;

describe("仕掛け扉", () => {
  it("扉は閉じていて通れない。床のスイッチを踏むと開き、全員に知らせが届いて通れるようになる", () => {
    const sim = makeRuin();
    const c = RUIN_CORRIDORS[1]!;
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const [dx, dz] = [(c.bx - c.ax) / len, (c.bz - c.az) / len];
    sim.addPlayer("a", { x: c.ax, z: c.az });
    sim.addPlayer("b", D2.start);
    sim.takeStatusUpdates();
    // 扉に向かって歩いても、扉の手前で止まる
    walk(sim, "a", dx, dz, 4);
    const door = RUIN_DOORS[0]!;
    expect(Math.hypot(me(sim).x - door.x, me(sim).z - door.z)).toBeGreaterThanOrEqual(door.r - 0.01);
    expect((me(sim).x - door.x) * dx + (me(sim).z - door.z) * dz).toBeLessThan(0);
    expect(sim.doorStates()).toEqual([false, false]);
    // スイッチを踏むと開き、2人とも新しい様子を受け取る
    sim.teleport("a", RUIN_SWITCHES[0]!.x, RUIN_SWITCHES[0]!.z);
    sim.tick(TICK_MS);
    expect(sim.doorStates()).toEqual([true, false]);
    const updates = sim.takeStatusUpdates();
    expect(updates.map(([id]) => id).sort()).toEqual(["a", "b"]);
    expect((updates[0]![1] as CaveStatusMessage).doors).toEqual([true, false]);
    // 開いた扉を通り抜けられる
    sim.teleport("a", c.ax, c.az);
    walk(sim, "a", dx, dz, 4);
    expect((me(sim).x - door.x) * dx + (me(sim).z - door.z) * dz).toBeGreaterThan(door.r);
  });

  it("D1 の洞窟の様子には、扉や仕掛けの項目は付かない（D2 だけ）", () => {
    const sim = makeRuin();
    sim.addPlayer("a", D2.start);
    expect(sim.takeStatusUpdates()).toEqual([["a", { type: "cave", cleared: false, opened: false, doors: [false, false], traps: [] }]]);
  });
});

describe("遺跡の番人", () => {
  it("光線の薙ぎ払いは前の扇にいる人に当たり、背中側の人には当たらない", () => {
    const sim = makeRuin([GUARDIAN]);
    sim.addPlayer("front", { x: 0, z: 127 });
    sim.addPlayer("back", { x: 0, z: 139 });
    const g = sim.enemies.all()[0]!;
    let hits: string[] = [];
    runFor(sim, 4, () => {
      hits = sim.takeHits().filter((h) => h.attackerId === g.id).map((h) => h.targetId).concat(hits);
      return hits.includes("front");
    });
    expect(hits).toContain("front");
    expect(hits).not.toContain("back");
    expect(me(sim, "front").hp).toBeLessThan(me(sim, "front").maxHp);
    expect(me(sim, "back").hp).toBe(me(sim, "back").maxHp);
    // 薙ぎ払いのあとは、すき（背中の弱点が出る）
    runFor(sim, 1.5, () => g.state === "recover");
    expect(g.state).toBe("recover");
  });

  it("すきのあいだ、背中から当てた攻撃は弱点で大きなダメージになり、前から当てたものはふつう", () => {
    const sim = makeRuin([GUARDIAN]);
    const g = sim.enemies.all()[0]!;
    sim.addPlayer("a", { x: 0, z: 134.2 });
    // 北を向いてすきを見せている番人
    const freeze = () => {
      g.state = "recover";
      g.timer = 10;
      g.facing = 0;
    };
    freeze();
    sim.takeHits();
    // 前（北）から、南を向いて斬る
    walk(sim, "a", 0, -0.05, SIM_DT, true);
    const front = sim.takeHits().find((h) => h.targetId === g.id)!;
    expect(front).toBeDefined();
    expect(front.weak).toBeUndefined();
    // 背中（南）へ回って、北を向いて斬る（攻撃の待ち時間は、入力を送っているあいだに減る）
    walk(sim, "a", 0, 0, 1);
    freeze();
    sim.teleport("a", 0, 129.8);
    sim.takeHits();
    walk(sim, "a", 0, 0.05, SIM_DT, true);
    const back = sim.takeHits().find((h) => h.targetId === g.id)!;
    expect(back.weak).toBe(true);
    expect(back.damage).toBe(Math.round(front.damage * ENEMY_DEFS.ruin_guardian.weakPoint!.mult));
    // すきでないときは、背中でもふつう
    walk(sim, "a", 0, 0, 1);
    // 構えのあいだは向きを変えないので、背中から当てられる
    g.state = "windup";
    g.timer = 10;
    g.facing = 0;
    sim.takeHits();
    walk(sim, "a", 0, 0.05, SIM_DT, true);
    const normal = sim.takeHits().find((h) => h.targetId === g.id)!;
    expect(normal.weak).toBeUndefined();
    expect(normal.damage).toBe(front.damage);
    expect(g.facing).toBe(0);
  });

  it("戦っているあいだ床の仕掛けを起動し、少したつと作動して上にいる人に当たる", () => {
    const sim = makeRuin([GUARDIAN]);
    const g = sim.enemies.all()[0]!;
    // 動かず、光線も撃たない番人にする（床の仕掛けだけを見る）
    g.def = { ...g.def, chaseSpeed: 0, attackRange: -100 };
    sim.addPlayer("a", { x: 0, z: 121 });
    sim.takeStatusUpdates();
    let traps: number[] = [];
    runFor(sim, 8, () => {
      const s = sim.takeStatusUpdates().find(([id]) => id === "a");
      if (s) traps = s[1].traps ?? [];
      return traps.length > 0;
    });
    expect(traps.length).toBeGreaterThanOrEqual(2);
    // 足元に起動した（まだ当たらない）
    expect(Math.hypot(traps[0]! - 0, traps[1]! - 121)).toBeLessThan(0.01);
    expect(me(sim).hp).toBe(me(sim).maxHp);
    runFor(sim, ENEMY_DEFS.ruin_guardian.traps!.delaySec + 0.2);
    expect(me(sim).hp).toBeLessThan(me(sim).maxHp);
    const last = sim.takeStatusUpdates().find(([id]) => id === "a")!;
    expect(last[1].traps).toEqual([]);
  });

  it("倒すと宝箱から素材と遺跡のレシピ書が入り、帰り道の光から出られる", () => {
    const sim = makeRuin([GUARDIAN]);
    const progress = new PlayerProgress();
    sim.addPlayer("a", { x: D2.chest.x, z: D2.chest.z - 1 }, progress, "token-a");
    sim.enemies.damage(sim.enemies.all()[0]!, 100_000, "a");
    runFor(sim, 0.2);
    expect(sim.cleared).toBe(true);
    const [, chest] = sim.takeChestResults()[0]!;
    expect(chest.recipe).toBe(D2.recipeBooks.find((id) => isRecipeForJob(id, "swordsman")));
    expect(progress.count("guardian_core")).toBeGreaterThan(0);
    expect(sim.leaveCheck("a")).toBe("far");
    sim.teleport("a", D2.bossExit.x, D2.bossExit.z);
    expect(sim.leaveCheck("a")).toBeNull();
    sim.teleport("a", D2.exit.x, D2.exit.z + 1);
    expect(sim.leaveCheck("a")).toBeNull();
  });
});
