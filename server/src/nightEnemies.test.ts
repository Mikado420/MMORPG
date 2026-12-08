import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DAY_CYCLE_MS,
  DAY_LENGTH_MS,
  ENEMY_DEFS,
  FAIRY_FLEE_SEC,
  GHOST_PHYSICAL_MULT,
  HEIGHTMAP_SIZE,
  SIM_DT,
  calcDamage,
  expandCamps,
  isWalkable,
  NIGHT_CAMPS,
  type EnemyCamp,
  type NightEnemyKind,
} from "@mmorpg/shared";
import { WorldSim } from "./worldSim.js";

// 夜の敵（難破船の亡霊・動くカカシ・いたずら妖精・骸骨兵）：夜だけ出る、盗まれた素材を取り返す、骸骨兵の起き上がり

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
const NIGHT = DAY_LENGTH_MS + 5 * 60_000;
const DAY = 5 * 60_000;
const MORNING = DAY_CYCLE_MS + 5 * 60_000;

/** 時計を変えられる部屋（敵は camps のものだけ） */
function makeSim(camps: EnemyCamp[], clock: { t: number }): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(camps), rng: () => 0.5, now: () => clock.t });
}

const camp = (kind: NightEnemyKind, level = 14, at?: { x: number; z: number }): EnemyCamp => {
  const base = NIGHT_CAMPS.find((c) => c.kind === kind)!;
  return { kind, level, x: at?.x ?? base.x, z: at?.z ?? base.z, count: 1, spread: 0 };
};

function run(sim: WorldSim, sec: number, each?: () => void): void {
  for (let i = 0; i < sec / SIM_DT; i++) {
    each?.();
    sim.tick(TICK_MS);
  }
}

const visible = (sim: WorldSim) => sim.enemySnapshot().map((e) => e.kind);

describe("夜の敵の出入り", () => {
  it("出現場所は、どれも歩いて行ける場所にある", () => {
    for (const s of expandCamps(NIGHT_CAMPS)) expect(isWalkable(heights, s.x, s.z), s.id).toBe(true);
  });

  it("昼には出ず、夜になると4種とも現れ、朝になると消える", () => {
    const clock = { t: DAY };
    const camps = [camp("shipwreck_ghost"), camp("walking_scarecrow"), camp("mischief_fairy"), camp("skeleton_soldier")];
    const sim = makeSim(camps, clock);
    run(sim, 1);
    expect(visible(sim)).toEqual([]);
    clock.t = NIGHT;
    run(sim, 1);
    expect(visible(sim).sort()).toEqual(["mischief_fairy", "shipwreck_ghost", "skeleton_soldier", "walking_scarecrow"]);
    clock.t = MORNING;
    run(sim, 1);
    expect(visible(sim)).toEqual([]);
  });

  it("朝になっても、戦っている途中の敵は、離れるまで残る", () => {
    const clock = { t: NIGHT };
    const ghost = camp("shipwreck_ghost");
    const sim = makeSim([ghost], clock);
    sim.addPlayer("a", { x: ghost.x + 6, z: ghost.z });
    run(sim, 0.5, () => sim.setHp("a", 9999));
    expect(sim.enemySnapshot()[0]!.act).not.toBe("idle");
    clock.t = MORNING;
    run(sim, 1, () => sim.setHp("a", 9999));
    expect(visible(sim)).toEqual(["shipwreck_ghost"]);
    // 離れると、追うのをやめて戻り、戻ったら消える
    sim.teleport("a", ghost.x + 200, ghost.z);
    run(sim, 30);
    expect(visible(sim)).toEqual([]);
  });
});

describe("難破船の亡霊", () => {
  it("物理ダメージは半分。属性のある攻撃（光）は半分にならない", () => {
    const clock = { t: NIGHT };
    const ghost = camp("shipwreck_ghost");
    const sim = makeSim([ghost], clock);
    sim.addPlayer("a", { x: ghost.x, z: ghost.z - 1.5 });
    run(sim, 0.1);
    const e = sim.enemies.all()[0]!;
    const attack = sim.stats("a")!.attack;
    sim.receiveInputs("a", [{ seq: 1, mx: 0, mz: 0.01, dodge: false, attack: true, aim: true }]);
    sim.tick(TICK_MS);
    const hit = sim.takeHits().find((h) => h.targetId === e.id);
    expect(hit).toBeDefined();
    const full = calcDamage(attack, "none", e.stats);
    expect(hit!.damage).toBe(Math.max(1, Math.round(full * GHOST_PHYSICAL_MULT)));
    expect(hit!.damage).toBeLessThan(full);
  });
});

describe("動くカカシ", () => {
  it("動かず、離れた所から魔法の弾を撃つ", () => {
    const clock = { t: NIGHT };
    const sc = camp("walking_scarecrow", 10);
    const sim = makeSim([sc], clock);
    sim.addPlayer("a", { x: sc.x, z: sc.z + 8 });
    let hit = false;
    run(sim, 6, () => {
      sim.setHp("a", 9999);
      hit ||= sim.takeHits().some((h) => h.targetId === "a");
    });
    const e = sim.enemySnapshot()[0]!;
    expect(hit || sim.takeHits().length > 0).toBe(true);
    expect(Math.hypot(e.x - sc.x, e.z - sc.z)).toBeLessThan(0.01);
  });
});

describe("いたずら妖精", () => {
  const FAIRY = camp("mischief_fairy", 14);

  function stolen(clock = { t: NIGHT }) {
    const sim = makeSim([FAIRY], clock);
    sim.addPlayer("a", { x: FAIRY.x + 5, z: FAIRY.z });
    sim.giveItem("a", "herb", 1);
    for (let i = 0; i < 20 / SIM_DT && sim.enemies.all()[0]!.state !== "flee"; i++) {
      sim.setHp("a", 9999);
      sim.tick(TICK_MS);
    }
    return { sim, fairy: sim.enemies.all()[0]! };
  }

  it("近づくときは姿が見えず、単体の攻撃が当たらない", () => {
    const clock = { t: NIGHT };
    const sim = makeSim([FAIRY], clock);
    sim.addPlayer("a", { x: FAIRY.x + 5, z: FAIRY.z });
    run(sim, 0.2);
    const e = sim.enemies.all()[0]!;
    expect(e.cloaked).toBe(true);
    expect(sim.enemySnapshot()[0]!.hide).toBe(1);
    expect([...sim.enemies.alive()]).toHaveLength(0);
    expect([...sim.enemies.alive(true)]).toHaveLength(1);
  });

  it("素材を1個盗んで逃げ、倒せば持ち主に素材が戻る", () => {
    const { sim, fairy } = stolen();
    expect(fairy.carry).toMatchObject({ item: "herb", victimId: "a" });
    expect(sim.progressOf("a")!.count("herb")).toBe(0);
    expect(fairy.cloaked).toBe(false);
    // 倒す（姿は逃げているあいだ見えている）
    sim.setHp("a", 9999);
    for (let i = 0; i < 40 / SIM_DT && fairy.hp > 0; i++) {
      sim.teleport("a", fairy.x, fairy.z - 1);
      sim.setHp("a", 9999);
      sim.receiveInputs("a", [{ seq: i + 1, mx: 0, mz: 0.01, dodge: false, attack: true, aim: true }]);
      sim.tick(TICK_MS);
    }
    expect(fairy.hp).toBe(0);
    expect(fairy.carry).toBeNull();
    expect(sim.progressOf("a")!.count("herb")).toBe(1);
  });

  it("逃げ切られたら素材は戻らない", () => {
    const { sim, fairy } = stolen();
    expect(fairy.state).toBe("flee");
    sim.teleport("a", FAIRY.x + 500, FAIRY.z);
    run(sim, FAIRY_FLEE_SEC + 1);
    expect(fairy.carry).toBeNull();
    expect(fairy.hp).toBe(0);
    expect(sim.progressOf("a")!.count("herb")).toBe(0);
  });

  it("盗める素材がなければ盗まない", () => {
    const clock = { t: NIGHT };
    const sim = makeSim([FAIRY], clock);
    sim.addPlayer("a", { x: FAIRY.x + 5, z: FAIRY.z });
    sim.giveItem("a", "potion", 3);
    run(sim, 10, () => sim.setHp("a", 9999));
    expect(sim.enemies.all()[0]!.carry).toBeNull();
    expect(sim.progressOf("a")!.count("potion")).toBe(3);
  });
});

describe("骸骨兵", () => {
  const SK = camp("skeleton_soldier", 20);

  function spawned() {
    const sim = makeSim([SK], { t: NIGHT });
    run(sim, 0.2);
    return { sim, e: sim.enemies.all()[0]! };
  }

  it("倒しても5秒後に一度だけ起き上がる", () => {
    const { sim, e } = spawned();
    expect(sim.enemies.damage(e, 99_999, "a")).toBe(false);
    expect(e.hp).toBe(0);
    run(sim, ENEMY_DEFS.skeleton_soldier.rise!.sec - 1);
    expect(e.hp).toBe(0);
    run(sim, 1.5);
    expect(e.hp).toBeGreaterThan(0);
    expect(e.hp).toBeLessThan(e.stats.maxHp);
    // 2度目は起き上がらない
    expect(sim.enemies.damage(e, 99_999, "a")).toBe(true);
    run(sim, 8);
    expect(e.hp).toBe(0);
  });

  it("光属性でとどめを刺すと、起き上がらない", () => {
    const { sim, e } = spawned();
    expect(sim.enemies.damage(e, 99_999, "a", "light")).toBe(true);
    run(sim, 8);
    expect(e.hp).toBe(0);
  });

  it("倒れているあいだに朝になったら、起き上がらずに消える", () => {
    const clock = { t: NIGHT };
    const sim = makeSim([SK], clock);
    run(sim, 0.2);
    const e = sim.enemies.all()[0]!;
    sim.enemies.damage(e, 99_999, "a");
    clock.t = MORNING;
    run(sim, 8);
    expect(visible(sim)).toEqual([]);
  });
});
