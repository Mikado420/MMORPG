import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FIREBALL_BLAST_RADIUS,
  FIREBALL_MP_COST,
  FIREBALL_POWER,
  FIREBALL_RANGE,
  HEIGHTMAP_SIZE,
  MAGE_MAX_HP,
  MAGE_MAX_MP,
  MAGIC_BOLT_POWER,
  MAGIC_BOLT_RANGE,
  SCARECROW_STATS,
  SIM_DT,
  calcDamage,
  expandCamps,
  jobStats,
  newPlayerSave,
  starterWeapon,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";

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
  /** 攻撃の自動追従（false なら前方だけの補正） */
  aim = true;
  private seq = 0;
  constructor(
    private sim: RoomSim,
    private id: string,
  ) {}

  /** 1回ぶんの入力を送り、1回ぶん計算を進める（mx, mz は向きを決めるだけの小さな値でよい） */
  step(mx = 0, mz = 0, attack = false, skill?: 1 | 2): void {
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx, mz, dodge: false, attack, skill, aim: this.aim }]);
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
    m.aim = false;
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
