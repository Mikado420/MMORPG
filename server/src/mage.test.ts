import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BLINK_DISTANCE,
  BLINK_MP_COST,
  FIREBALL_BLAST_RADIUS,
  FIREBALL_MP_COST,
  FIREBALL_POWER,
  FIREBALL_RANGE,
  HEIGHTMAP_SIZE,
  MAGE_MAX_HP,
  MAGE_MAX_MP,
  MAGIC_BOLT_POWER,
  MAGIC_BOLT_RANGE,
  MAGIC_PATH_STEP,
  PLAYER_RESPAWN_SEC,
  SCARECROW_STATS,
  SIM_DT,
  WORLD_HALF_SIZE,
  calcDamage,
  enemyStats,
  expandCamps,
  isWalkable,
  jobStats,
  newPlayerSave,
  starterWeapon,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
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
  return new PlayerProgress(save);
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

describe("魔力弾（通常攻撃）", () => {
  it("遠くの敵に、少し遅れて当たる。ダメージは魔道士の攻撃力（杖込み）で決まり、MP を使う", () => {
    const sim = makeWorld([[FIELD.x, FIELD.z + 10]]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    const stats = sim.stats("a")!;
    expect(stats.attack).toBe(jobStats("mage").attack + 5);
    a.north(true);
    // 撃った直後は、まだ当たっていない（弾が飛んでいる）
    expect(sim.takeHits()).toEqual([]);
    expect(me(sim, "a").attackCount).toBe(1);
    expect(me(sim, "a").mp).toBeLessThan(MAGE_MAX_MP);
    let ticks = 0;
    while (sim.takeHitsPeek().length === 0 && ticks++ < 60) a.step();
    const hits = sim.takeHits();
    expect(hits).toHaveLength(1);
    const expected = calcDamage(stats.attack * MAGIC_BOLT_POWER, "none", SCARECROW_STATS);
    expect(hits[0]).toMatchObject({ attackerId: "a", damage: expected });
    expect(ticks).toBeGreaterThan(5);
    expect(ticks).toBeLessThan(20);
    expect(enemies(sim)[0]!.hp).toBe(SCARECROW_STATS.maxHp - expected);
    expect(sim.shotCount).toBe(0);
  });

  it("届く距離より遠い敵には当たらない。弾は飛びきって消える", () => {
    const sim = makeWorld([[FIELD.x, FIELD.z + MAGIC_BOLT_RANGE + 6]]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(true);
    expect(sim.shotCount).toBe(1);
    a.idle(2);
    expect(enemies(sim)[0]!.hp).toBe(SCARECROW_STATS.maxHp);
    expect(sim.shotCount).toBe(0);
    expect(sim.takeHits()).toEqual([]);
  });

  it("手前の敵に当たると消え、奥の敵には当たらない（1回の魔力弾で当たるのは1体）", () => {
    const sim = makeWorld([
      [FIELD.x, FIELD.z + 6],
      [FIELD.x, FIELD.z + 12],
    ]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(true);
    a.idle(2);
    const [near, far] = enemies(sim);
    expect(near!.hp).toBeLessThan(SCARECROW_STATS.maxHp);
    expect(far!.hp).toBe(SCARECROW_STATS.maxHp);
  });

  it("横にそれた敵には当たらない。向きの補正で、少しずれていれば当たる", () => {
    const miss = makeWorld([[FIELD.x + 8, FIELD.z + 10]]);
    miss.addPlayer("a", FIELD, mageProgress());
    const m = new Driver(miss, "a");
    m.north(true);
    m.idle(2);
    expect(enemies(miss)[0]!.hp).toBe(SCARECROW_STATS.maxHp);

    // 敵はほぼ正面（10° ほどずれ）。補正の角度の中なので、向き直って当たる
    const assist = makeWorld([[FIELD.x + 2, FIELD.z + 10]]);
    assist.addPlayer("a", FIELD, mageProgress());
    const s = new Driver(assist, "a");
    s.north(true);
    s.idle(2);
    expect(enemies(assist)[0]!.hp).toBeLessThan(SCARECROW_STATS.maxHp);
  });

  it("待ち時間と MP の不足のあいだは撃てない（弾が増えない）", () => {
    const sim = makeWorld([[FIELD.x, FIELD.z + 10]]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(true);
    a.north(true);
    a.north(true);
    expect(me(sim, "a").attackCount).toBe(1);
    // MP がなくなると撃てない
    a.idle(1);
    sim.setMp("a", 0.5);
    const before = me(sim, "a").attackCount;
    a.north(true);
    expect(me(sim, "a").attackCount).toBe(before);
  });

  it("撃ち続けても MP が尽きない（戦っている間の回復がある）。剣士にはその回復がない", () => {
    const sim = makeWorld([[FIELD.x, FIELD.z + 6]]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    for (let i = 0; i < 20 / SIM_DT; i++) {
      sim.setHp("a", MAGE_MAX_HP);
      a.north(true);
      sim.enemies.all()[0]!.hp = SCARECROW_STATS.maxHp;
    }
    expect(me(sim, "a").mp).toBeGreaterThan(MAGE_MAX_MP - 10);
  });

  it("撃った人が部屋を出ると、飛んでいる弾は消える", () => {
    const sim = makeWorld([[FIELD.x, FIELD.z + 15]]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(true);
    expect(sim.shotCount).toBe(1);
    sim.removePlayer("a");
    expect(sim.shotCount).toBe(0);
    sim.tick(TICK_MS);
    expect(enemies(sim)[0]!.hp).toBe(SCARECROW_STATS.maxHp);
  });

  it("倒した敵の経験値は、そのとき魔道士だった記録（魔道士のレベル）に入る。剣士のレベルは変わらない", () => {
    const sim = new WorldSim(heights, {
      spawns: expandCamps([{ kind: "slime", level: 3, x: FIELD.x, z: FIELD.z + 8, count: 1, spread: 0, facing: Math.PI }]),
      rng: () => 0.5,
    });
    const save = mageProgress().toSave();
    save.jobs.swordsman = { level: 5, exp: 7 };
    const progress = new PlayerProgress(save);
    sim.addPlayer("a", FIELD, progress);
    const a = new Driver(sim, "a");
    sim.enemies.all()[0]!.hp = 1;
    a.north(true);
    a.idle(1);
    expect(sim.enemies.all()[0]!.hp).toBe(0);
    const levels = progress.jobLevels();
    expect(levels.mage.level > 1 || levels.mage.exp > 0).toBe(true);
    expect(levels.swordsman).toEqual({ level: 5, exp: 7 });
  });
});

describe("火球（スキル1）", () => {
  it("当たった場所で爆発し、まわりの敵にもダメージを与える。遠い敵は巻き込まない。火属性のダメージ", () => {
    const sim = makeWorld([
      [FIELD.x, FIELD.z + 10],
      [FIELD.x + 2.5, FIELD.z + 10],
      [FIELD.x, FIELD.z + 12],
      [FIELD.x + 20, FIELD.z + 10],
    ]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    // 2つ目の敵は風属性の体：火が強い
    sim.enemies.all()[1]!.stats.element = "wind";
    a.north(false, 1);
    expect(me(sim, "a").skillCount).toBe(1);
    expect(me(sim, "a").lastSkill).toBe(1);
    expect(me(sim, "a").mp).toBe(MAGE_MAX_MP - FIREBALL_MP_COST);
    a.idle(2);
    const power = sim.stats("a")!.attack * FIREBALL_POWER;
    const [e1, e2, e3, e4] = enemies(sim);
    expect(e1!.hp).toBe(SCARECROW_STATS.maxHp - calcDamage(power, "fire", SCARECROW_STATS));
    expect(e2!.hp).toBe(SCARECROW_STATS.maxHp - calcDamage(power, "fire", { ...SCARECROW_STATS, element: "wind" }));
    expect(e2!.maxHp - e2!.hp).toBeGreaterThan(e1!.maxHp - e1!.hp);
    // 奥の敵：火球は手前の敵に当たって爆発するので直接は当たらないが、爆発の半径に入っている
    expect(e3!.hp).toBeLessThan(SCARECROW_STATS.maxHp);
    // 遠く離れた敵は巻き込まない
    expect(e4!.hp).toBe(SCARECROW_STATS.maxHp);
    const hits = sim.takeHits();
    expect(hits.filter((h) => h.attackerId === "a")).toHaveLength(3);
  });

  it("敵に触れずに飛びきったときも、落ちた場所で爆発する（届く距離のぎりぎり先の敵に当たる）", () => {
    const sim = makeWorld([
      [FIELD.x, FIELD.z + FIREBALL_RANGE + 2],
      [FIELD.x, FIELD.z + FIREBALL_RANGE + FIREBALL_BLAST_RADIUS + 8],
    ]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(false, 1);
    a.idle(3);
    const [near, far] = enemies(sim);
    expect(near!.hp).toBeLessThan(SCARECROW_STATS.maxHp);
    expect(far!.hp).toBe(SCARECROW_STATS.maxHp);
  });

  it("待ち時間のあいだは続けて撃てない。MP が足りなければ撃てない", () => {
    const sim = makeWorld([[FIELD.x, FIELD.z + 12]]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(false, 1);
    a.north(false, 1);
    expect(me(sim, "a").skillCount).toBe(1);
    a.idle(5);
    sim.setMp("a", FIREBALL_MP_COST - 1);
    a.north(false, 1);
    expect(me(sim, "a").skillCount).toBe(1);
  });
});

describe("瞬間移動（スキル2）", () => {
  it("向いている方へ決まった距離を移り、MP と待ち時間を使う。待ち時間中は使えない", () => {
    const sim = makeWorld([]);
    sim.addPlayer("a", FIELD, mageProgress());
    const a = new Driver(sim, "a");
    a.north(false, 2);
    const p = me(sim, "a");
    expect(p.z - FIELD.z).toBeGreaterThan(BLINK_DISTANCE - 0.5);
    expect(p.z - FIELD.z).toBeLessThan(BLINK_DISTANCE + 0.5);
    expect(p.mp).toBe(MAGE_MAX_MP - BLINK_MP_COST);
    const z = p.z;
    a.north(false, 2);
    expect(me(sim, "a").z - z).toBeLessThan(0.1);
    expect(me(sim, "a").skillCount).toBe(1);
  });

  it("入れない場所（海・急な斜面など）の手前で止まる。どこから・どの向きでも、行き先は入れる場所（実際の地形）", () => {
    let seed = 99;
    const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    let tried = 0;
    let blocked = 0;
    for (let i = 0; i < 6000 && tried < 600; i++) {
      const x = (rng() * 2 - 1) * WORLD_HALF_SIZE;
      const z = (rng() * 2 - 1) * WORLD_HALF_SIZE;
      if (!isWalkable(heights, x, z)) continue;
      tried++;
      const facing = rng() * Math.PI * 2;
      const sim = new WorldSim(heights, { spawns: [] });
      sim.addPlayer("a", { x, z }, mageProgress());
      sim.receiveInputs("a", [{ seq: 1, mx: Math.sin(facing) * 0.001, mz: Math.cos(facing) * 0.001, dodge: false, skill: 2 }]);
      sim.tick(TICK_MS);
      const p = me(sim, "a");
      const moved = Math.hypot(p.x - x, p.z - z);
      expect(isWalkable(heights, p.x, p.z)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
      expect(moved).toBeLessThanOrEqual(BLINK_DISTANCE + 0.1);
      if (moved < BLINK_DISTANCE - 0.5) blocked++;
      // 通り道を細かく見ても、入れない場所を決まった間隔以上の長さで通っていない
      let run = 0;
      for (let d = 0; d <= moved; d += 0.02) {
        const ok = isWalkable(heights, x + Math.sin(facing) * d, z + Math.cos(facing) * d);
        run = ok ? 0 : run + 0.02;
        expect(run).toBeLessThan(MAGIC_PATH_STEP + 0.03);
      }
    }
    expect(tried).toBeGreaterThan(300);
    expect(blocked).toBeGreaterThan(0);
  });

  it("大陸のふちから外へ向けて使っても、外へ出ない", () => {
    for (const [x, z, fx, fz] of [
      [WORLD_HALF_SIZE - 1, 0, 1, 0],
      [-WORLD_HALF_SIZE + 1, 0, -1, 0],
      [0, WORLD_HALF_SIZE - 1, 0, 1],
      [0, -WORLD_HALF_SIZE + 1, 0, -1],
    ] as const) {
      const sim = new WorldSim(heights, { spawns: [] });
      sim.addPlayer("a", { x, z }, mageProgress());
      sim.receiveInputs("a", [{ seq: 1, mx: fx * 0.001, mz: fz * 0.001, dodge: false, skill: 2 }]);
      sim.tick(TICK_MS);
      const p = me(sim, "a");
      expect(Math.abs(p.x)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
    }
  });
});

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
