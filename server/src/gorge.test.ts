import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  MAGIC_BOLT_POWER,
  SIM_DT,
  calcDamage,
  enemyStats,
  expandCamps,
  newPlayerSave,
  starterWeapon,
  type EnemyCamp,
  type EnemySnapshot,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 霧の渓谷（D2・I0）：ミストドラゴンの尾の薙ぎ払い、水晶スライムの魔法の跳ね返し、ミストフェアリーの冷たい霧（動きを遅くする）、岩トカゲの待ち伏せ

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

/** 草原の、平らで入れる場所 */
const FIELD = { x: -30, z: -570 };

function makeSim(camps: EnemyCamp[]): WorldSim {
  return new WorldSim(heights, { spawns: expandCamps(camps), rng: () => 0.5 });
}

function mageProgress(): PlayerProgress {
  const save = newPlayerSave("魔法使い");
  save.job = "mage";
  save.equipment.weapon = starterWeapon("mage");
  save.gear = [{ id: "wood_sword", quality: 1, plus: 0 }];
  return new PlayerProgress(save);
}

const enemy = (sim: WorldSim, id: string): EnemySnapshot => sim.enemySnapshot().find((e) => e.id === id)!;
const player = (sim: WorldSim, id: string) => sim.snapshot().find((p) => p.id === id)!;

/** 1回ぶんの入力（向きだけ北にして動かない）を送り、計算を進める */
function step(sim: WorldSim, seq: number, attack = false, mx = 0, mz = 0.01): void {
  sim.receiveInputs("a", [{ seq, mx, mz, dodge: false, attack }]);
  sim.tick(TICK_MS);
}

describe("水晶スライムの魔法の跳ね返し", () => {
  const camp: EnemyCamp = { kind: "crystal_slime", level: 26, x: FIELD.x, z: FIELD.z + 12, count: 1, spread: 0 };

  it("魔道士の魔力弾は、スライムにダメージを与えず、撃った人が跳ね返しのダメージを受ける", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", FIELD, mageProgress());
    const stats = sim.stats("a")!;
    const slime = enemyStats("crystal_slime", 26);
    let seq = 0;
    step(sim, ++seq, true);
    for (let i = 0; i < 60 && sim.takeHitsPeek().length === 0; i++) step(sim, ++seq);
    const hits = sim.takeHits();
    expect(hits).toHaveLength(1);
    const full = calcDamage(stats.attack * MAGIC_BOLT_POWER, "none", slime);
    const back = Math.max(1, Math.round(full * ENEMY_DEFS.crystal_slime.reflect!.ratio));
    expect(hits[0]).toMatchObject({ attackerId: "crystal_slime-1", targetId: "a", damage: back, reflect: true });
    expect(enemy(sim, "crystal_slime-1").hp).toBe(slime.maxHp);
    expect(player(sim, "a").hp).toBe(player(sim, "a").maxHp - back);
  });

  it("跳ね返しでは倒れない（HP は 1 より下がらない）。撃たれたスライムは撃った人を狙う", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", FIELD, mageProgress());
    sim.setHp("a", 1);
    let seq = 0;
    step(sim, ++seq, true);
    for (let i = 0; i < 60 && sim.takeHitsPeek().length === 0; i++) step(sim, ++seq);
    expect(player(sim, "a").hp).toBe(1);
    expect(enemy(sim, "crystal_slime-1").act).not.toBe("idle");
  });

  it("剣の攻撃（物理）は跳ね返さず、ふつうより大きなダメージを与える", () => {
    const sim = makeSim([{ ...camp, z: FIELD.z + 1.8 }]);
    sim.addPlayer("a", FIELD);
    const stats = sim.stats("a")!;
    const slime = enemyStats("crystal_slime", 26);
    step(sim, 1, true);
    const hit = sim.takeHits().find((h) => h.attackerId === "a")!;
    const normal = calcDamage(stats.attack, "none", slime);
    expect(hit.damage).toBe(Math.max(1, Math.round(normal * ENEMY_DEFS.crystal_slime.reflect!.physical)));
    expect(hit.damage).toBeGreaterThan(normal);
    expect(hit.reflect).toBeUndefined();
    expect(enemy(sim, "crystal_slime-1").hp).toBe(slime.maxHp - hit.damage);
  });
});

describe("ミストフェアリーの冷たい霧", () => {
  const camp: EnemyCamp = { kind: "harpy", level: 26, x: FIELD.x, z: FIELD.z + 6, count: 1, spread: 0 };

  it("構えのあと、まわりの人に小さなダメージと、動きが遅くなる状態を与える", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", FIELD);
    sim.addPlayer("b", { x: FIELD.x + 3, z: FIELD.z });
    sim.addPlayer("far", { x: FIELD.x, z: FIELD.z - 60 });
    let seq = 0;
    for (let i = 0; i < 200 && enemy(sim, "harpy-1").act !== "windup"; i++) step(sim, ++seq);
    expect(enemy(sim, "harpy-1").act).toBe("windup");
    expect(player(sim, "a").slowLeft).toBe(0);
    for (let i = 0; i < ENEMY_DEFS.harpy.windupSec / SIM_DT + 3; i++) step(sim, ++seq);
    expect(player(sim, "a").slowLeft).toBeGreaterThan(ENEMY_DEFS.harpy.screech!.slowSec - 1);
    expect(player(sim, "a").hp).toBeLessThan(player(sim, "a").maxHp);
    // 声が届く所にいたもう1人も遅くなる。遠くの人は遅くならない
    expect(player(sim, "b").slowLeft).toBeGreaterThan(0);
    expect(player(sim, "far").slowLeft).toBe(0);
    expect(enemy(sim, "harpy-1").act).toBe("dash");
  });

  it("遅くなっているあいだは歩くのが遅く、時間がたつと元に戻る（server が持つ値で）", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", FIELD);
    let seq = 0;
    for (let i = 0; i < 200 && player(sim, "a").slowLeft === 0; i++) step(sim, ++seq);
    expect(player(sim, "a").slowLeft).toBeGreaterThan(0);
    // 敵から離れる向き（南）へ歩いて、速さを見る
    for (let i = 0; i < 30; i++) step(sim, ++seq, false, 0, -1);
    expect(player(sim, "a").speed).toBeLessThanOrEqual(7.5 * 0.5 + 1e-6);
    for (let i = 0; i < 6 / SIM_DT; i++) step(sim, ++seq, false, 0, -1);
    expect(player(sim, "a").slowLeft).toBe(0);
  });
});

describe("岩トカゲの待ち伏せ", () => {
  const camp: EnemyCamp = { kind: "rock_lizard", level: 24, x: FIELD.x, z: FIELD.z + 8, count: 1, spread: 0 };

  it("岩に化けて動かず、近づくと正体を現して襲ってくる", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", FIELD);
    expect(enemy(sim, "rock_lizard-1").hide).toBe(1);
    let seq = 0;
    // 遠いあいだ（反応する距離 aggroRange より近くても）は岩のまま、動かない
    for (let i = 0; i < 120; i++) step(sim, ++seq);
    const still = enemy(sim, "rock_lizard-1");
    expect(still.hide).toBe(1);
    expect([still.x, still.z]).toEqual([camp.x, camp.z]);
    // 近づくと正体を現す
    for (let i = 0; i < 40 && enemy(sim, "rock_lizard-1").hide === 1; i++) step(sim, ++seq, false, 0, 1);
    expect(enemy(sim, "rock_lizard-1").hide).toBe(0);
    for (let i = 0; i < 90 && player(sim, "a").hp === player(sim, "a").maxHp; i++) step(sim, ++seq);
    expect(player(sim, "a").hp).toBeLessThan(player(sim, "a").maxHp);
  });

  it("遠くから攻撃すると、岩のままでもダメージを受けて正体を現す", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", FIELD, mageProgress());
    let seq = 0;
    step(sim, ++seq, true);
    for (let i = 0; i < 60 && sim.takeHitsPeek().length === 0; i++) step(sim, ++seq);
    const e = enemy(sim, "rock_lizard-1");
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(e.hide).toBe(0);
  });
});

describe("ミストドラゴンの尾の薙ぎ払い", () => {
  const camp: EnemyCamp = { kind: "mist_lord", level: 29, x: FIELD.x, z: FIELD.z + 5, count: 1, spread: 0 };
  const tail = ENEMY_DEFS.mist_lord.tail!;

  it("近くの人だけに当たり、体から遠ざかる向きへはじく。離れた人は当たらない", () => {
    const sim = makeSim([camp]);
    sim.addPlayer("a", FIELD);
    sim.addPlayer("far", { x: FIELD.x, z: FIELD.z - 10 });
    sim.setHp("far", 10000);
    let seq = 0;
    for (let i = 0; i < 100 && enemy(sim, "mist_lord-1").tail !== 1; i++) step(sim, ++seq);
    const boss = enemy(sim, "mist_lord-1");
    expect(boss.tail).toBe(1);
    expect(boss.act).toBe("windup");
    const before = Math.hypot(player(sim, "a").x - boss.x, player(sim, "a").z - boss.z);
    const farHp = player(sim, "far").hp;
    for (let i = 0; i < tail.windupSec / SIM_DT + 3 && player(sim, "a").hp === player(sim, "a").maxHp; i++) step(sim, ++seq);
    expect(player(sim, "a").hp).toBeLessThan(player(sim, "a").maxHp);
    const after = Math.hypot(player(sim, "a").x - boss.x, player(sim, "a").z - boss.z);
    expect(after).toBeGreaterThan(before + tail.knockback * 0.2);
    expect(player(sim, "far").hp).toBe(farHp);
    expect(enemy(sim, "mist_lord-1").act).toBe("dash");
  });

  it("近くに誰もいなければ、尾は構えず、ふつうの急降下の構えになる", () => {
    const sim = makeSim([{ ...camp, z: FIELD.z + 14 }]);
    sim.addPlayer("a", FIELD);
    let seq = 0;
    for (let i = 0; i < 200 && enemy(sim, "mist_lord-1").act !== "windup"; i++) step(sim, ++seq);
    expect(enemy(sim, "mist_lord-1").act).toBe("windup");
    expect(enemy(sim, "mist_lord-1").tail).toBe(0);
  });
});
