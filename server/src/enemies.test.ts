import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DROP_PICKUP_DELAY_SEC,
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  SIM_DT,
  SWORDSMAN_STATS,
  calcDamage,
  enemyExp,
  enemyStats,
  expandCamps,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

/** 草原の、平らで入れる場所 */
const FIELD = { x: -30, z: -570 };

function makeSim(camps: EnemyCamp[], rng: () => number = () => 0.5): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(camps), rng });
}

/** 入力の seq を数えながら送って進める */
class Driver {
  private seq = 0;
  constructor(
    private sim: WorldSim,
    private id: string,
  ) {}

  step(mx = 0, mz = 0, attack = false): void {
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx, mz, dodge: false, attack }]);
    this.sim.tick(TICK_MS);
  }
}

const enemy = (sim: WorldSim, id: string): EnemySnapshot => sim.enemySnapshot().find((e) => e.id === id)!;
const me = (sim: WorldSim) => sim.snapshot()[0]!;

describe("草原スライム", () => {
  it("近くのプレイヤーにゆっくり近づき、構えてから体当たりする", () => {
    const sim = makeSim([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 5 });
    const a = new Driver(sim, "a");
    const acts = new Set<string>();
    for (let i = 0; i < 5 / SIM_DT && sim.takeHits().length === 0; i++) {
      a.step();
      acts.add(enemy(sim, "slime-1").act);
    }
    expect([...acts]).toEqual(expect.arrayContaining(["move", "windup", "dash"]));
    const damage = calcDamage(enemyStats("slime", 1).attack * ENEMY_DEFS.slime.power, "wind", SWORDSMAN_STATS);
    expect(me(sim).hp).toBe(SWORDSMAN_STATS.maxHp - damage);
    // ゆっくり近づく（プレイヤーより遅い）
    expect(ENEMY_DEFS.slime.chaseSpeed).toBeLessThan(6);
  });

  it("群れの1体を叩くと、同じ群れの仲間も向かってくる", () => {
    const sim = makeSim([{ kind: "slime", level: 1, ...FIELD, count: 3, spread: 3 }]);
    // 気づかれない距離から、1体だけに攻撃を当てたことにする
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 12 });
    const target = [...sim.enemies.alive()][0]!;
    sim.enemies.damage(target, 1, "a");
    for (const e of sim.enemies.alive()) {
      expect(e.state).toBe("chase");
      expect(e.targetId).toBe("a");
    }
    const startZ = sim.enemySnapshot().map((e) => e.z);
    const a = new Driver(sim, "a");
    for (let i = 0; i < 30; i++) a.step();
    sim.enemySnapshot().forEach((e, i) => expect(e.z).toBeGreaterThan(startZ[i]!));
  });

  it("HP が 0 のプレイヤーは狙わない", () => {
    const sim = makeSim([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 2 });
    sim.setHp("a", 0);
    const a = new Driver(sim, "a");
    for (let i = 0; i < 3 / SIM_DT; i++) a.step();
    expect(sim.takeHits()).toEqual([]);
    expect(enemy(sim, "slime-1").act).not.toBe("windup");
  });
});

describe("角兎", () => {
  it("素早く近づき、離れた所から突進して当たる", () => {
    const sim = makeSim([{ kind: "rabbit", level: 2, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x + 10, z: FIELD.z });
    const a = new Driver(sim, "a");
    let dashFrom: number | null = null;
    for (let i = 0; i < 3 / SIM_DT && sim.takeHits().length === 0; i++) {
      a.step();
      const r = enemy(sim, "rabbit-1");
      if (r.act === "windup") dashFrom = Math.hypot(r.x - me(sim).x, r.z - me(sim).z);
    }
    // 体がふれる距離よりずっと手前から構える
    expect(dashFrom).toBeGreaterThan(ENEMY_DEFS.rabbit.radius + 0.4 + 2);
    const damage = calcDamage(enemyStats("rabbit", 2).attack * ENEMY_DEFS.rabbit.power, "wind", SWORDSMAN_STATS);
    expect(me(sim).hp).toBe(SWORDSMAN_STATS.maxHp - damage);
  });

  it("突進は構えの最後に向きが決まり、横へ動けばよけられる", () => {
    const sim = makeSim([{ kind: "rabbit", level: 2, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 7 });
    const a = new Driver(sim, "a");
    // 構えるまで待つ
    for (let i = 0; i < 90 && enemy(sim, "rabbit-1").act !== "windup"; i++) a.step();
    expect(enemy(sim, "rabbit-1").act).toBe("windup");
    // 構えが終わるまで待ってから、横へ走る（すでに向きが決まっている突進から外れる）
    while (enemy(sim, "rabbit-1").act === "windup") a.step();
    for (let i = 0; i < 10; i++) a.step(1, 0);
    expect(sim.takeHits()).toEqual([]);
  });

  it("出現位置から離れすぎたら追うのをやめて戻り、HP も元に戻る", () => {
    const sim = makeSim([{ kind: "rabbit", level: 2, ...FIELD, count: 1, spread: 0 }]);
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 8 });
    const rabbit = [...sim.enemies.alive()][0]!;
    sim.enemies.damage(rabbit, 5, "a");
    const a = new Driver(sim, "a");
    // 北へ逃げ続ける（HP が減らないようにする）
    let maxFromHome = 0;
    for (let i = 0; i < 15 / SIM_DT; i++) {
      sim.setHp("a", 100);
      a.step(0, 1);
      maxFromHome = Math.max(maxFromHome, Math.hypot(rabbit.x - FIELD.x, rabbit.z - FIELD.z));
    }
    expect(maxFromHome).toBeLessThan(ENEMY_DEFS.rabbit.leashRange + 1);
    expect(Math.hypot(rabbit.x - FIELD.x, rabbit.z - FIELD.z)).toBeLessThan(ENEMY_DEFS.rabbit.wanderRadius + 0.5);
    expect(rabbit.hp).toBe(rabbit.stats.maxHp);
  });
});

describe("倒したとき", () => {
  /** スライムを倒すまで叩く（どの乱数でもアイテムを落とすよう、rng は 0） */
  function killSlime(players: string[]): { sim: WorldSim; a: Driver } {
    const sim = makeSim([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }], () => 0);
    const drivers = players.map((id, i) => {
      sim.addPlayer(id, { x: FIELD.x + (i === 0 ? 0 : 1.5), z: FIELD.z + (i === 0 ? -1.5 : 0) });
      return new Driver(sim, id);
    });
    const dirs: Array<[number, number]> = [[0, 0.01], [-0.01, 0]];
    for (let i = 0; i < 300 && sim.enemySnapshot()[0]!.hp > 0; i++) {
      drivers.forEach((d, k) => d.step(...dirs[k]!, true));
    }
    expect(sim.enemySnapshot()[0]!.hp).toBe(0);
    return { sim, a: drivers[0]! };
  }

  it("素材を落とし、近くにいれば拾って持ち物に入る", () => {
    const { sim, a } = killSlime(["a"]);
    expect(sim.dropSnapshot()).toMatchObject([{ item: "slime_jelly", count: 1 }]);
    sim.takeInventoryUpdates();
    for (let i = 0; i < (DROP_PICKUP_DELAY_SEC + 0.5) / SIM_DT; i++) a.step();
    expect(sim.dropSnapshot()).toEqual([]);
    expect(sim.takePickups()).toEqual([{ playerId: "a", item: "slime_jelly", count: 1 }]);
    expect(sim.takeInventoryUpdates()).toEqual([["a", [{ item: "slime_jelly", count: 1 }]]]);
  });

  it("遠くに落ちたアイテムは、歩いて近づくと拾える", () => {
    const { sim, a } = killSlime(["a"]);
    const drop = sim.dropSnapshot()[0]!;
    // いったん離れてから戻る
    for (let i = 0; i < 20; i++) a.step(0, -1);
    expect(sim.dropSnapshot()).toHaveLength(1);
    for (let i = 0; i < 200 && sim.dropSnapshot().length > 0; i++) {
      const p = me(sim);
      const d = Math.hypot(drop.x - p.x, drop.z - p.z);
      a.step((drop.x - p.x) / d, (drop.z - p.z) / d);
    }
    expect(sim.progressOf("a")!.count("slime_jelly")).toBe(1);
  });

  it("ダメージを与えた全員に経験値が入り、しばらくすると同じ場所に戻る", () => {
    const { sim, a } = killSlime(["a", "b"]);
    const exp = enemyExp("slime", 1);
    expect(sim.snapshot().map((p) => p.exp)).toEqual([exp, exp]);
    for (let i = 0; i < (ENEMY_DEFS.slime.respawnSec - 1) / SIM_DT; i++) a.step();
    expect(sim.enemySnapshot()[0]!.hp).toBe(0);
    for (let i = 0; i < 2 / SIM_DT; i++) a.step();
    expect(sim.enemySnapshot()[0]).toMatchObject({ hp: enemyStats("slime", 1).maxHp });
  });

  it("経験値がたまるとレベルが上がる", () => {
    const { sim } = killSlime(["a"]);
    const p = sim.progressOf("a")!;
    expect(p.level).toBe(1);
    p.gainExp(100);
    expect(sim.snapshot()[0]!.level).toBeGreaterThan(1);
  });
});
