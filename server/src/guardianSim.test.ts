import { describe, expect, it } from "vitest";
import {
  ARENA,
  BIND_SEC,
  GUARDIAN_CAMPS,
  GUARDIAN_MOVES,
  GUARDIAN_ROOTS,
  GUARDIAN_SUMMON,
  PILLARS,
  PILLAR_RADIUS,
  PLAYER_RADIUS,
  ROAR_WINDUP_SEC,
  SIM_DT,
  expandCamps,
  guardianScale,
} from "@mmorpg/shared";
import { createDungeonSim } from "./dungeonSims.js";
import type { EnemySim } from "./enemyTypes.js";
import { GuardianSim } from "./guardianSim.js";

const TICK_MS = SIM_DT * 1000;

/** いつも同じ並びになる乱数 */
function seeded(seed = 7): () => number {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

const makeSim = (rng = seeded()) => new GuardianSim({ spawns: expandCamps(GUARDIAN_CAMPS), rng });
const guardianOf = (sim: GuardianSim) => sim.guardian()!;
const runFor = (sim: GuardianSim, sec: number, until: () => boolean = () => false): void => {
  for (let i = 0; i < sec / SIM_DT && !until(); i++) sim.tick(TICK_MS);
};
const holdOf = (sim: GuardianSim, id: string) => sim.snapshot().find((p) => p.id === id)!.holdLeft ?? 0;
const status = (sim: GuardianSim) => sim.takeStatusUpdates().at(-1)?.[1].guardian;

/** 守護神の HP を、最大 HP のその割合にする */
function setHpRatio(g: EnemySim, ratio: number): void {
  g.hp = Math.ceil(g.stats.maxHp * ratio);
}

/** 動かず、ふつうの技を出さない守護神にする（蔦の拘束・咆哮だけを見る） */
function calm(sim: GuardianSim): void {
  sim.passive = true;
}

describe("守護神の戦いの場", () => {
  it("D4 の洞窟の番号からは守護神の計算が作られ、入口の間に立つ。守護神は広場の奥にいる", () => {
    const sim = createDungeonSim("d4");
    expect(sim).toBeInstanceOf(GuardianSim);
    sim.addPlayer("a");
    expect(sim.snapshot()[0]!.z).toBeLessThan(4);
    const g = (sim as GuardianSim).guardian()!;
    expect(Math.hypot(g.x - ARENA.x, g.z - ARENA.z)).toBeLessThan(ARENA.r);
  });
});

describe("段階の切り替わり", () => {
  it("HP が 70% を切ると段階2で森の精霊を呼び、40% を切ると段階3で根の範囲攻撃を使う", () => {
    const sim = makeSim();
    sim.addPlayer("a", { x: 0, z: ARENA.z - 3 });
    runFor(sim, 1);
    expect(sim.fight.phase).toBe(1);
    expect(guardianOf(sim).def.summon).toBeUndefined();
    setHpRatio(guardianOf(sim), 0.6);
    runFor(sim, 6, () => sim.enemies.all().some((e) => e.kind === "forest_spirit"));
    expect(sim.fight.phase).toBe(2);
    expect(sim.enemies.all().filter((e) => e.kind === "forest_spirit").length).toBe(GUARDIAN_SUMMON.count);
    setHpRatio(guardianOf(sim), 0.3);
    runFor(sim, 6, () => guardianOf(sim).def.traps !== undefined);
    expect(sim.fight.phase).toBe(3);
    expect(guardianOf(sim).def.traps).toEqual(GUARDIAN_ROOTS);
    expect(status(sim)?.phase).toBe(3);
  });

  it("技は突進・薙ぎ払い・踏みつけのどれかで、遠い相手には突進する", () => {
    const sim = makeSim();
    sim.addPlayer("a", { x: 0, z: ARENA.z - 14 });
    runFor(sim, 0.5);
    expect(sim.fight.move).toBe("charge");
    expect(guardianOf(sim).def.sweep).toBe(GUARDIAN_MOVES.charge.sweep);
  });
});

describe("蔦の拘束", () => {
  it("段階2で1人が縛られて動けなくなり、何もしなければ約2.5秒でほどける", () => {
    const sim = makeSim();
    calm(sim);
    sim.addPlayer("a", { x: 0, z: ARENA.z - 8 });
    setHpRatio(guardianOf(sim), 0.6);
    runFor(sim, 8, () => holdOf(sim, "a") > 0);
    expect(holdOf(sim, "a")).toBeGreaterThan(BIND_SEC - 0.2);
    expect(status(sim)?.bound).toEqual(["a"]);
    // 縛られているあいだは、歩こうとしても動かない
    const before = sim.snapshot()[0]!;
    for (let i = 0; i < 10; i++) {
      sim.receiveInputs("a", [{ seq: i + 1, mx: 1, mz: 0, dodge: true }]);
      sim.tick(TICK_MS);
    }
    const after = sim.snapshot()[0]!;
    expect(after.x).toBeCloseTo(before.x, 5);
    let t = 0;
    while (holdOf(sim, "a") > 0 && t < 5) {
      sim.tick(TICK_MS);
      t += SIM_DT;
    }
    expect(t + 10 * SIM_DT).toBeGreaterThan(BIND_SEC - 0.2);
    expect(t + 10 * SIM_DT).toBeLessThan(BIND_SEC + 0.2);
    expect(status(sim)?.bound).toEqual([]);
  });

  it("振りほどく（連打する）と、早くほどける。連打しすぎの分は数えない", () => {
    const sim = makeSim();
    calm(sim);
    sim.addPlayer("a", { x: 0, z: ARENA.z - 8 });
    setHpRatio(guardianOf(sim), 0.6);
    runFor(sim, 8, () => holdOf(sim, "a") > 0);
    // 1回の計算で何度押しても、1回ぶんしか縮まない
    const h0 = holdOf(sim, "a");
    for (let i = 0; i < 10; i++) sim.struggle("a");
    expect(h0 - holdOf(sim, "a")).toBeLessThan(0.2);
    let t = 0;
    while (holdOf(sim, "a") > 0 && t < 5) {
      sim.struggle("a");
      sim.tick(TICK_MS);
      t += SIM_DT;
    }
    expect(t).toBeLessThan(BIND_SEC * 0.6);
  });
});

describe("森の咆哮と柱の陰", () => {
  /** 柱の陰（守護神から見て柱の真後ろ）と、陰にならない場所 */
  function spots(g: EnemySim) {
    const p = PILLARS[0]!;
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    const k = PILLAR_RADIUS + PLAYER_RADIUS + 0.5;
    return {
      hidden: { x: p.x + ((p.x - g.x) / d) * k, z: p.z + ((p.z - g.z) / d) * k },
      open: { x: g.x + 6, z: g.z },
    };
  }

  it("角が光って3秒後に、柱の陰にいない人だけが大ダメージを受ける", () => {
    const sim = makeSim();
    calm(sim);
    const g = guardianOf(sim);
    const at = spots(g);
    sim.addPlayer("a", at.hidden);
    sim.addPlayer("b", at.open);
    setHpRatio(g, 0.3);
    // 森の精霊・根で倒れないよう、毎回 HP を満たし、森の精霊は消す（咆哮だけを見る）
    const keepAlive = () => {
      for (const id of ["a", "b"]) sim.setHp(id, 1000);
      sim.enemies.dismissSummons();
    };
    runFor(sim, 10, () => {
      keepAlive();
      return (status(sim)?.roar ?? 0) > 0;
    });
    sim.takeHits();
    const hpB = sim.snapshot().find((p) => p.id === "b")!.hp;
    let t = 0;
    let roars = 0;
    while (roars === 0 && t < ROAR_WINDUP_SEC + 1) {
      sim.tick(TICK_MS);
      t += SIM_DT;
      roars = status(sim)?.roars ?? roars;
    }
    expect(t).toBeGreaterThan(ROAR_WINDUP_SEC - 0.2);
    const roarHits = sim.takeHits().filter((h) => h.attackerId === g.id && h.damage > 80);
    expect(roarHits.map((h) => h.targetId)).toEqual(["b"]);
    expect(sim.snapshot().find((p) => p.id === "b")!.hp).toBeLessThan(hpB);
  });
});

describe("人数による強さ", () => {
  it("人数が増えると守護神の HP が増え、減ると戻る", () => {
    const sim = makeSim();
    sim.addPlayer("a");
    const solo = guardianOf(sim).stats.maxHp;
    sim.addPlayer("b");
    sim.addPlayer("c");
    expect(guardianOf(sim).stats.maxHp).toBe(Math.round(solo * guardianScale(3).hp));
    sim.removePlayer("b");
    sim.removePlayer("c");
    expect(guardianOf(sim).stats.maxHp).toBe(solo);
  });
});
