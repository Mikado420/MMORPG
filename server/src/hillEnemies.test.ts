import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  SIM_DT,
  STARTER_STATS,
  calcDamage,
  enemyStats,
  expandCamps,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { WorldSim } from "./worldSim.js";

// 風車の丘の敵（ハウンド・ワイルドボア・ゴブリン・キングボア）の動き

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

/** 草原の、平らで入れる場所（動きだけを確かめるので、丘でなくてよい） */
const FIELD = { x: -30, z: -570 };

function makeSim(camps: EnemyCamp[], rng: () => number = () => 0.5): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(camps), rng });
}

class Driver {
  private seq = 0;
  constructor(
    private sim: WorldSim,
    private id: string,
  ) {}

  step(mx = 0, mz = 0, attack = false, dodge = false): void {
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx, mz, dodge, attack }]);
    this.sim.tick(TICK_MS);
  }
}

const enemy = (sim: WorldSim, id: string): EnemySnapshot => sim.enemySnapshot().find((e) => e.id === id)!;
const player = (sim: WorldSim, id: string) => sim.snapshot().find((p) => p.id === id)!;

describe("ハウンド", () => {
  it("群れで、相手のまわりのばらばらの向きに回り込んでから噛みつく（囲む）", () => {
    const sim = makeSim([{ kind: "wild_dog", level: 1, ...FIELD, count: 3, spread: 3 }]);
    const me = { x: FIELD.x, z: FIELD.z + 9 };
    sim.addPlayer("a", me);
    const a = new Driver(sim, "a");
    const bearings = new Map<string, number>();
    for (let i = 0; i < 8 / SIM_DT && bearings.size < 3; i++) {
      sim.setHp("a", 100);
      a.step();
      for (const e of sim.enemySnapshot()) {
        if (e.act === "windup" && !bearings.has(e.id)) bearings.set(e.id, Math.atan2(e.x - me.x, e.z - me.z));
      }
    }
    expect(bearings.size).toBe(3);
    // 3匹がそれぞれ別の向きから構える（どの2匹も 60度以上はなれている）
    const list = [...bearings.values()];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const d = Math.abs(Math.atan2(Math.sin(list[i]! - list[j]!), Math.cos(list[i]! - list[j]!)));
        expect(d).toBeGreaterThan(Math.PI / 3);
      }
    }
  });
});

describe("ワイルドボア", () => {
  it("硬い：同じ攻撃でも、ハウンドより受けるダメージが少ない", () => {
    expect(calcDamage(STARTER_STATS.attack, "none", enemyStats("boar", 8))).toBeLessThan(
      calcDamage(STARTER_STATS.attack, "none", enemyStats("wild_dog", 8)),
    );
  });

  it("離れた所から長く構え、まっすぐ遠くまで突進して当たる", () => {
    const sim = makeSim([{ kind: "boar", level: 7, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 9 });
    const a = new Driver(sim, "a");
    let windupTicks = 0;
    let windupDist = 0;
    for (let i = 0; i < 5 / SIM_DT && sim.takeHits().length === 0; i++) {
      a.step();
      const e = enemy(sim, "boar-1");
      if (e.act === "windup") {
        windupTicks++;
        windupDist = Math.hypot(e.x - FIELD.x, e.z - (FIELD.z + 9));
      }
    }
    expect(windupTicks * SIM_DT).toBeGreaterThan(0.7);
    expect(windupDist).toBeGreaterThan(ENEMY_DEFS.boar.radius + 0.4 + 4);
    const damage = calcDamage(enemyStats("boar", 7).attack * ENEMY_DEFS.boar.power, "earth", STARTER_STATS);
    expect(player(sim, "a").hp).toBe(STARTER_STATS.maxHp - damage);
  });

  it("突進が始まってから横へ回避すれば当たらず、猪は遠くまで走り抜ける", () => {
    const sim = makeSim([{ kind: "boar", level: 7, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 9 });
    const a = new Driver(sim, "a");
    for (let i = 0; i < 150 && enemy(sim, "boar-1").act !== "dash"; i++) a.step();
    const from = enemy(sim, "boar-1");
    a.step(1, 0, false, true);
    let to = from;
    for (let i = 0; i < 40; i++) {
      a.step();
      const e = enemy(sim, "boar-1");
      if (e.act !== "dash") break;
      to = e;
    }
    expect(sim.takeHits()).toEqual([]);
    expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(ENEMY_DEFS.rabbit.dashDistance);
  });
});

describe("ゴブリン", () => {
  it("群れの1体を叩くと、仲間も向かってくる。近づいて殴る", () => {
    const sim = makeSim([{ kind: "goblin", level: 1, x: FIELD.x, z: FIELD.z, count: 3, spread: 3 }]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 16 });
    const one = [...sim.enemies.alive()][0]!;
    sim.enemies.damage(one, 1, "a");
    const a = new Driver(sim, "a");
    for (let i = 0; i < 6 / SIM_DT; i++) {
      sim.setHp("a", 100);
      a.step();
    }
    const near = sim.enemySnapshot().filter((e) => Math.hypot(e.x - FIELD.x, e.z - (FIELD.z + 16)) < 4);
    expect(near.length).toBeGreaterThanOrEqual(2);
  });
});

describe("キングボア", () => {
  it("広い突進は、横に並んだ2人の両方に1回ずつ当たり、止まらずに走り抜ける", () => {
    const sim = makeSim([{ kind: "boar_king", level: 14, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x - 1.5, z: FIELD.z + 12 });
    sim.addPlayer("b", { x: FIELD.x + 1.5, z: FIELD.z + 12 });
    let seq = 0;
    const hits: Array<{ targetId: string }> = [];
    let dashTicks = 0;
    for (let i = 0; i < 8 / SIM_DT && dashTicks < 60; i++) {
      sim.setHp("a", 1000);
      sim.setHp("b", 1000);
      seq++;
      sim.receiveInputs("a", [{ seq, mx: 0, mz: 0, dodge: false }]);
      sim.receiveInputs("b", [{ seq, mx: 0, mz: 0, dodge: false }]);
      sim.tick(TICK_MS);
      hits.push(...sim.takeHits());
      if (enemy(sim, "boar_king-1").act === "dash") dashTicks++;
      else if (dashTicks > 0) break;
    }
    expect(hits.map((h) => h.targetId).sort()).toEqual(["a", "b"]);
    // 当たっても止まらない（ふつうの突進なら当たった所で止まる）
    expect(dashTicks * SIM_DT).toBeGreaterThan(ENEMY_DEFS.boar_king.dashSec * 0.8);
  });

  it("倒すとキングボアの大牙を落とし、一定時間たつと同じ場所にまた現れる", () => {
    const sim = makeSim([{ kind: "boar_king", level: 14, ...FIELD, count: 1, spread: 0 }], () => 0);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 40 });
    const king = [...sim.enemies.alive()][0]!;
    expect(sim.enemies.damage(king, king.hp, "a")).toBe(true);
    const a = new Driver(sim, "a");
    // 倒した処理（ドロップ）は WorldSim の攻撃から行うので、ここでは出現の間隔だけを確かめる
    for (let i = 0; i < (ENEMY_DEFS.boar_king.respawnSec - 1) / SIM_DT; i++) a.step();
    expect(enemy(sim, "boar_king-1").hp).toBe(0);
    for (let i = 0; i < 2 / SIM_DT; i++) a.step();
    expect(enemy(sim, "boar_king-1")).toMatchObject({ hp: enemyStats("boar_king", 14).maxHp, x: FIELD.x, z: FIELD.z });
    expect(ENEMY_DEFS.boar_king.drops.find((d) => d.item === "boar_king_tusk")?.chance).toBe(1);
  });
});
