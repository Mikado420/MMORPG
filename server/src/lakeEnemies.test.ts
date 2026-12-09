import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  PLAYER_RADIUS,
  SIM_DT,
  expandCamps,
  inLakeWater,
  isWalkable,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { WorldSim } from "./worldSim.js";

// 鏡の湖の敵（レイクトード・アギト・水の精霊）の動き

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

/** 湿地の、平らで入れる場所 */
const MARSH = { x: -640, z: -260 };

function makeSim(camps: EnemyCamp[]): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(camps), rng: () => 0.5 });
}

const enemy = (sim: WorldSim, id: string): EnemySnapshot => sim.enemySnapshot().find((e) => e.id === id)!;
const player = (sim: WorldSim, id: string) => sim.snapshot().find((p) => p.id === id)!;

function step(sim: WorldSim, ids: string[], seq: number): void {
  for (const id of ids) sim.receiveInputs(id, [{ seq, mx: 0, mz: 0, dodge: false }]);
  sim.tick(TICK_MS);
}

/** 湖の南岸：岸の入れる所（陸）と、そこから北へ少し入った水の中 */
function shore(): { land: { x: number; z: number }; water: { x: number; z: number } } {
  const x = -577;
  let z = -140;
  while (isWalkable(heights, x, z + 0.5)) z += 0.5;
  const land = { x, z: z - 0.5 };
  let wz = z;
  while (!inLakeWater(x, wz)) wz += 0.5;
  return { land, water: { x, z: wz + 3 } };
}

describe("レイクトード", () => {
  it("離れた所から舌をのばし、当たった人をカエルの目の前まで引き寄せる", () => {
    const sim = makeSim([{ kind: "lake_frog", level: 9, ...MARSH, count: 1, spread: 0 }]);
    const start = { x: MARSH.x, z: MARSH.z + 6.5 };
    sim.addPlayer("a", start);
    let hit = false;
    let seq = 0;
    for (let i = 0; i < 6 / SIM_DT && !hit; i++) {
      step(sim, ["a"], ++seq);
      hit = sim.takeHits().some((h) => h.targetId === "a");
    }
    expect(hit).toBe(true);
    const frogAtHit = enemy(sim, "lake_frog-1");
    // 引き寄せ終わるまで待つ（すきのあいだに引っぱる）
    for (let i = 0; i < ENEMY_DEFS.lake_frog.recoverSec / SIM_DT; i++) step(sim, ["a"], ++seq);
    const me = player(sim, "a");
    const gap = Math.hypot(me.x - frogAtHit.x, me.z - frogAtHit.z);
    expect(gap).toBeLessThan(ENEMY_DEFS.lake_frog.radius + PLAYER_RADIUS + ENEMY_DEFS.lake_frog.shot!.pull! + 0.3);
    expect(Math.hypot(start.x - frogAtHit.x, start.z - frogAtHit.z) - gap).toBeGreaterThan(3);
    expect(me.hp).toBeLessThan(me.maxHp);
  });

  it("舌を横へ回避すれば当たらず、引き寄せられない", () => {
    const sim = makeSim([{ kind: "lake_frog", level: 9, ...MARSH, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: MARSH.x, z: MARSH.z + 6.5 });
    let seq = 0;
    for (let i = 0; i < 200 && enemy(sim, "lake_frog-1").act !== "dash"; i++) step(sim, ["a"], ++seq);
    sim.receiveInputs("a", [{ seq: ++seq, mx: 1, mz: 0, dodge: true }]);
    sim.tick(TICK_MS);
    const after = player(sim, "a");
    for (let i = 0; i < 1.5 / SIM_DT; i++) step(sim, ["a"], ++seq);
    expect(sim.takeHits().filter((h) => h.targetId === "a")).toEqual([]);
    expect(Math.hypot(player(sim, "a").x - MARSH.x, player(sim, "a").z - MARSH.z)).toBeGreaterThanOrEqual(
      Math.hypot(after.x - MARSH.x, after.z - MARSH.z) - 0.01,
    );
  });
});

describe("アギト", () => {
  it("水の中に潜っているあいだは攻撃が当たらず、岸に近づくと飛び出して体当たりする。陸ではすきに攻撃が当たる", () => {
    const { land, water } = shore();
    const sim = makeSim([{ kind: "giant_catfish", level: 12, ...water, count: 1, spread: 0 }]);
    // はじめは遠くにいる（気づかれない）
    sim.addPlayer("a", { x: land.x, z: land.z - 40 });
    let seq = 0;
    step(sim, ["a"], ++seq);
    expect(enemy(sim, "giant_catfish-1").act).toMatch(/idle|move/);
    expect([...sim.enemies.alive()]).toHaveLength(0);
    // 岸に立つと、水の中から飛び出してくる
    sim.teleport("a", land.x, land.z);
    let hit = false;
    let sawWindup = false;
    for (let i = 0; i < 8 / SIM_DT && !hit; i++) {
      sim.setHp("a", 500);
      step(sim, ["a"], ++seq);
      if (enemy(sim, "giant_catfish-1").act === "windup") sawWindup = true;
      hit = sim.takeHits().some((h) => h.targetId === "a");
    }
    expect(sawWindup).toBe(true);
    expect(hit).toBe(true);
    // 体当たりのあとのすき：姿を見せていて、攻撃が当たる
    for (let i = 0; i < 10 && enemy(sim, "giant_catfish-1").act === "dash"; i++) step(sim, ["a"], ++seq);
    expect(enemy(sim, "giant_catfish-1").act).toBe("recover");
    expect([...sim.enemies.alive()].map((e) => e.id)).toEqual(["giant_catfish-1"]);
  });
});

describe("水の精霊", () => {
  it("離れた所から水の魔法を放ち、近づかれると下がる", () => {
    const sim = makeSim([{ kind: "water_spirit", level: 14, ...MARSH, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: MARSH.x, z: MARSH.z + 10 });
    let seq = 0;
    let hit = false;
    for (let i = 0; i < 6 / SIM_DT && !hit; i++) {
      step(sim, ["a"], ++seq);
      hit = sim.takeHits().some((h) => h.targetId === "a");
    }
    expect(hit).toBe(true);
    // 近くに来られたら、（魔法のあとのすきが終わってから）離れる
    sim.teleport("a", MARSH.x, MARSH.z + 2);
    const before = enemy(sim, "water_spirit-1");
    for (let i = 0; i < (ENEMY_DEFS.water_spirit.recoverSec + 0.8) / SIM_DT; i++) step(sim, ["a"], ++seq);
    const after = enemy(sim, "water_spirit-1");
    const me = player(sim, "a");
    expect(Math.hypot(after.x - me.x, after.z - me.z)).toBeGreaterThan(Math.hypot(before.x - me.x, before.z - me.z));
  });
});
