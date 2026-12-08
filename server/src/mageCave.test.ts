import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEIGHTMAP_SIZE,
  MAGE_MAX_HP,
  MAGE_MAX_MP,
  PLAYER_RESPAWN_SEC,
  SCARECROW_STATS,
  SIM_DT,
  enemyStats,
  expandCamps,
  newPlayerSave,
  starterWeapon,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { RoomSim } from "./roomSim.js";
import { WorldSim } from "./worldSim.js";

// 魔道士：魔力弾・火球の当たり判定（server）、瞬間移動が壁・範囲外へ抜けないこと、洞窟でも戦えること

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

/** 草原の、平らで入れる場所（かかしのそば） */
const FIELD = { x: 8, z: -640 };

function mageProgress(): PlayerProgress {
  const save = newPlayerSave("魔法使い");
  save.job = "mage";
  save.equipment.weapon = starterWeapon("mage");
  save.gear = [{ id: "wood_sword", quality: 1, plus: 0 }];
  return new PlayerProgress(learnSkills(save));
}

const dummies = (list: Array<[number, number]>): EnemyCamp[] =>
  list.map(([x, z]) => ({ kind: "scarecrow", level: 1, x, z, count: 1, spread: 0, facing: Math.PI }));

function makeWorld(spots: Array<[number, number]>): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(dummies(spots)), rng: () => 0.5 });
}

class Driver {
  private seq = 0;
  constructor(
    private sim: RoomSim,
    private id: string,
  ) {}

  /** 1回ぶんの入力を送り、1回ぶん計算を進める（mx, mz は向きを決めるだけの小さな値でよい） */
  step(mx = 0, mz = 0, attack = false, skill?: 1 | 2): void {
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx, mz, dodge: false, attack, skill }]);
    this.sim.tick(TICK_MS);
  }

  /** 北（+z）向きに */
  north(attack = false, skill?: 1 | 2): void {
    this.step(0, 0.01, attack, skill);
  }

  idle(sec: number): void {
    for (let i = 0; i < sec / SIM_DT; i++) this.step();
  }
}

const enemies = (sim: RoomSim): EnemySnapshot[] => sim.enemySnapshot();
const me = (sim: RoomSim, id: string) => sim.snapshot().find((p) => p.id === id)!;

describe("洞窟の中の魔道士", () => {
  /** 入口の広間 */
  const HALL = { x: 0, z: 1 };

  function makeCave(camps: EnemyCamp[]): CaveSim {
    return new CaveSim({ spawns: expandCamps(camps), rng: () => 0.5 });
  }

  it("魔力弾で洞窟の敵を倒せる。経験値は魔道士のレベルに入る（剣士のレベルは変わらない）", () => {
    const sim = makeCave([{ kind: "goblin", level: 8, x: 0, z: 16, count: 1, spread: 0, facing: Math.PI }]);
    const progress = mageProgress();
    sim.addPlayer("a", HALL, progress);
    const a = new Driver(sim, "a");
    const goblin = sim.enemies.all()[0]!;
    goblin.hp = 1;
    a.north(true);
    a.idle(1);
    expect(goblin.hp).toBe(0);
    const levels = progress.jobLevels();
    expect(levels.mage.level > 1 || levels.mage.exp > 0).toBe(true);
    expect(levels.swordsman).toEqual({ level: 1, exp: 0 });
    expect(progress.level).toBe(levels.mage.level);
  });

  it("洞窟の壁を越えては当たらない。壁の向こうの敵は無事", () => {
    // 入口の広間の東の壁（半径 8）の向こうに敵がいる
    const sim = makeCave([{ kind: "scarecrow", level: 1, x: 11, z: 1, count: 1, spread: 0, facing: 0 }]);
    sim.addPlayer("a", HALL, mageProgress());
    const a = new Driver(sim, "a");
    for (const skill of [undefined, 1] as const) {
      a.step(0.01, 0, skill === undefined, skill);
      a.idle(2);
    }
    expect(sim.enemies.all()[0]!.hp).toBe(SCARECROW_STATS.maxHp);
    expect(sim.shotCount).toBe(0);
    expect(sim.takeHits()).toEqual([]);
  });

  it("瞬間移動は洞窟の壁を抜けない。あらゆる向きに使っても、広間の中に収まる", () => {
    for (let i = 0; i < 72; i++) {
      const facing = (i * Math.PI * 2) / 72;
      const sim = makeCave([]);
      sim.addPlayer("a", { x: 0, z: 1 }, mageProgress());
      sim.receiveInputs("a", [{ seq: 1, mx: Math.sin(facing) * 0.001, mz: Math.cos(facing) * 0.001, dodge: false, skill: 2 }]);
      sim.tick(TICK_MS);
      const p = me(sim, "a");
      // 入口の広間（半径 8）から出ていても、通路の中だけ（北の通路）。そのほかの向きは広間の壁の手前で止まる
      const inHall = Math.hypot(p.x, p.z) <= 8;
      const inCorridor = Math.abs(p.x) <= 2 && p.z >= 5 && p.z <= 24;
      expect(inHall || inCorridor).toBe(true);
    }
  });

  it("洞窟の中でも、職業が魔道士だと魔道士の強さ・MP になる", () => {
    const sim = makeCave([]);
    sim.addPlayer("a", HALL, mageProgress());
    expect(me(sim, "a")).toMatchObject({ job: "mage", maxHp: MAGE_MAX_HP, maxMp: MAGE_MAX_MP, mp: MAGE_MAX_MP });
    expect(enemyStats("goblin", 8).maxHp).toBeGreaterThan(0);
  });
});

describe("倒れて復活したとき", () => {
  it("魔道士は MP が魔道士の最大値で復活する（剣士の最大値ではない）", () => {
    const sim = makeWorld([]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(false, 2);
    expect(me(sim, "a").mp).toBeLessThan(MAGE_MAX_MP);
    sim.setHp("a", 0);
    a.idle(PLAYER_RESPAWN_SEC + 1);
    expect(me(sim, "a")).toMatchObject({ hp: MAGE_MAX_HP, mp: MAGE_MAX_MP, maxMp: MAGE_MAX_MP });
  });
});
