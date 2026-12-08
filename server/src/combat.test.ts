import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ATTACK_COOLDOWN,
  HEIGHTMAP_SIZE,
  SCARECROW_MAX_HP,
  SCARECROW_RESET_SEC,
  SCARECROW_STATS,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  SLASH_HIT_INTERVAL,
  SLASH_POWER,
  SWORDSMAN_MAX_MP,
  THRUST_POWER,
  STARTER_STATS,
  calcDamage,
  isWalkable,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

/** 剣士の通常攻撃1回で、かかしに入るダメージ */
const HIT = calcDamage(STARTER_STATS.attack, "none", SCARECROW_STATS);
const TICK_MS = SIM_DT * 1000;

/** 入力の seq を数えながら送って進める */
class Driver {
  /** 攻撃の自動追従（false なら前方だけの補正） */
  aim = true;
  private seq = 0;
  constructor(
    private sim: WorldSim,
    private id: string,
  ) {}

  /** 1回ぶんの入力を送り、1回ぶん計算を進める */
  step(mx: number, mz: number, attack = false, skill?: 1 | 2): void {
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx, mz, dodge: false, attack, skill, aim: this.aim }]);
    this.sim.tick(TICK_MS);
  }

  /** 待ち時間が過ぎるまで、その場で待つ */
  waitCooldown(): void {
    for (let i = 0; i < Math.ceil(ATTACK_COOLDOWN / SIM_DT) + 1; i++) this.step(0, 0);
  }
}

const scarecrowHp = (sim: WorldSim) => sim.enemySnapshot().find((e) => e.kind === "scarecrow")!.hp;

describe("訓練用のかかし", () => {
  it("王都の外の、入れる場所に立っている", () => {
    expect(isWalkable(heights, SCARECROW_X, SCARECROW_Z)).toBe(true);
    const sim = new WorldSim(heights);
    const [e] = sim.enemySnapshot();
    expect(e).toMatchObject({ kind: "scarecrow", x: SCARECROW_X, z: SCARECROW_Z, hp: SCARECROW_MAX_HP });
  });
});

describe("通常攻撃（server の当たり判定とダメージ）", () => {
  it("南から北を向いて攻撃すると当たり、決まった量だけ HP が減る", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 });
    const a = new Driver(sim, "a");
    a.step(0, 1, true);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - HIT);
    expect(sim.takeHits()).toEqual([{ attackerId: "a", targetId: "scarecrow-1", damage: HIT, hp: SCARECROW_MAX_HP - HIT }]);
    // 取り出したら空になる
    expect(sim.takeHits()).toEqual([]);
  });

  it("少し横を向いていても、向きを補正して当たる", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X - 1.5, z: SCARECROW_Z - 1.5 });
    const a = new Driver(sim, "a");
    a.step(0, 0.01, true); // ほぼ北向き（かかしは北東）
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - HIT);
    const me = sim.snapshot()[0]!;
    expect(me.facing).toBeCloseTo(Math.PI / 4, 1);
    expect(me.attackCount).toBe(1);
  });

  it("背を向けていたり、遠すぎたりすると当たらない", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 });
    sim.addPlayer("b", { x: SCARECROW_X, z: SCARECROW_Z - 10 });
    const a = new Driver(sim, "a");
    const b = new Driver(sim, "b");
    a.aim = false;
    b.aim = false;
    a.step(0, -0.01, true); // 南を向く
    b.step(0, 0.01, true); // 北を向くが遠い
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP);
    expect(sim.takeHits()).toEqual([]);
  });

  it("待ち時間の間は、攻撃を送り続けても1回しか当たらない", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 });
    const a = new Driver(sim, "a");
    for (let i = 0; i < Math.floor(ATTACK_COOLDOWN / SIM_DT) - 1; i++) a.step(0, 0, true);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - HIT);
    a.waitCooldown();
    a.step(0, 0, true);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - HIT * 2);
  });

  it("2人で叩くと、2人ぶん減る", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 });
    sim.addPlayer("b", { x: SCARECROW_X + 2, z: SCARECROW_Z });
    new Driver(sim, "a").step(0, 0.01, true);
    new Driver(sim, "b").step(-0.01, 0, true);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - HIT * 2);
  });

  it("HP が 0 になると当たらなくなり、しばらくして元に戻る", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 });
    const a = new Driver(sim, "a");
    const needed = Math.ceil(SCARECROW_MAX_HP / HIT);
    for (let i = 0; i < needed; i++) {
      a.step(0, 0.01, true);
      a.waitCooldown();
    }
    expect(scarecrowHp(sim)).toBe(0);
    sim.takeHits();
    a.step(0, 0.01, true);
    expect(sim.takeHits()).toEqual([]);
    for (let i = 0; i < Math.ceil(SCARECROW_RESET_SEC / SIM_DT) + 1; i++) sim.tick(TICK_MS);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP);
  });

  it("プレイヤーにも HP がある", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a");
    expect(sim.snapshot()[0]).toMatchObject({ hp: STARTER_STATS.maxHp, maxHp: STARTER_STATS.maxHp });
  });
});

describe("剣士のスキル（server の判定）", () => {
  const dmg = (power: number) => calcDamage(STARTER_STATS.attack * power, "none", SCARECROW_STATS);

  it("斬り払いは2回斬り、待ち時間中は使えない", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, new PlayerProgress(learnSkills()));
    const a = new Driver(sim, "a");
    a.step(0, 0, false, 1);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - dmg(SLASH_POWER));
    for (let i = 0; i < Math.ceil(SLASH_HIT_INTERVAL / SIM_DT) + 1; i++) a.step(0, 0);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - 2 * dmg(SLASH_POWER));
    // 待ち時間中は何も起きない
    a.step(0, 0, false, 1);
    for (let i = 0; i < 20; i++) a.step(0, 0);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - 2 * dmg(SLASH_POWER));
    expect(sim.snapshot()[0]!.slashCooldownLeft).toBeGreaterThan(0);
  });

  it("踏み込み斬りは離れた敵に近づいて斬り、MP を使う", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 4 }, new PlayerProgress(learnSkills()));
    const a = new Driver(sim, "a");
    a.step(0, 0, false, 2);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - dmg(THRUST_POWER));
    const me = sim.snapshot()[0]!;
    expect(me.z).toBeGreaterThan(SCARECROW_Z - 4 + 1);
    expect(me.mp).toBeLessThan(SWORDSMAN_MAX_MP);
  });
});

describe("攻撃の自動追従（server）", () => {
  it("入のとき、背を向けていても近くの敵へ向いて当たる", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, new PlayerProgress(learnSkills()));
    new Driver(sim, "a").step(0, -0.01, true);
    expect(scarecrowHp(sim)).toBe(SCARECROW_MAX_HP - HIT);
  });
});
