import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BLESSING_SEC,
  CLERIC_SUPPORT_RANGE,
  DISCORD_SEC,
  EARTH_SPIRIT_HP_RATIO,
  FIRE_SPIRIT_SEC,
  HEIGHTMAP_SIZE,
  MARCH_SEC,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  SPIRIT_BIT_EARTH,
  SPIRIT_BIT_FIRE,
  WATER_LANCE_SLOW_MULT,
  emptyJobSkills,
  expandCamps,
  newPlayerSave,
  raiseSkill,
  setSkillSlot,
  skillNode,
  type JobId,
  type JobSkillSave,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import type { PlayerCombat } from "./playerCombat.js";
import { poisonPlayer } from "./playerStatus.js";
import { WorldSim } from "./worldSim.js";

// 魔道士・聖職者のスキルツリーのスキル：精霊の召喚と消える条件、仲間への強化・状態異常の治療（2人分の接続を含む）

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
const FIELD = { x: -30, z: -570 };

/** 職業のスキルを、plan（id → スキルレベル）のとおり、決まりどおりに上げた育て方にする。slots は枠に入れるアクティブ */
function skills(job: JobId, plan: Record<string, number>, slots: string[]): JobSkillSave {
  const s = emptyJobSkills();
  // 前提のスキルを先に上げてから、そのスキルを上げる
  const ensure = (id: string, lv: number): void => {
    for (const r of skillNode(job, id)!.requires) ensure(r.id, r.level);
    while ((s.levels[id] ?? 0) < lv) expect(raiseSkill(job, 35, s, id)).toBeNull();
  };
  for (const [id, lv] of Object.entries(plan)) ensure(id, lv);
  for (const id of slots) ensure(id, 1);
  s.slots = [null, null, null, null];
  slots.forEach((id, i) => setSkillSlot(job, s, i, id));
  return s;
}

function progress(job: JobId, sk: JobSkillSave, level = 35): PlayerProgress {
  const save = learnSkills(newPlayerSave("テスト"));
  save.job = job;
  save.jobs[job].level = level;
  save.skills[job] = sk;
  return new PlayerProgress(save);
}

class Driver {
  private seq = 0;
  constructor(
    private sim: WorldSim,
    private id: string,
  ) {}
  step(opts: { skill?: number; attack?: boolean } = {}): void {
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx: 0, mz: 0, dodge: false, attack: opts.attack ?? false, skill: opts.skill, aim: true }]);
    this.sim.tick(TICK_MS);
  }
  wait(sec: number): void {
    for (let i = 0; i < Math.ceil(sec / SIM_DT); i++) this.step();
  }
}

/** 1人を、かかしの南 dz に置く。ほかの人は others（id → { job, skills, dx }）で、同じ高さの東に置く */
function world(
  job: JobId,
  sk: JobSkillSave,
  dz = 3,
  others: Record<string, { job: JobId; dx: number; sk?: JobSkillSave }> = {},
) {
  const sim = new WorldSim(heights);
  const z = SCARECROW_Z - dz;
  sim.addPlayer("a", { x: SCARECROW_X, z }, progress(job, sk));
  for (const [id, o] of Object.entries(others)) sim.addPlayer(id, { x: SCARECROW_X + o.dx, z }, progress(o.job, o.sk ?? learnSkills().skills[o.job]));
  const drivers: Record<string, Driver> = { a: new Driver(sim, "a") };
  for (const id of Object.keys(others)) drivers[id] = new Driver(sim, id);
  const scarecrow = sim.enemies.all().find((e) => e.kind === "scarecrow")!;
  const me = sim.players.get("a")!;
  me.move.mp = 999;
  const combat = (sim as unknown as { combat: PlayerCombat }).combat;
  // 全員が同時に1回ずつ進む（何もしない人は空の入力）
  const tick = (opts: { skill?: number } = {}) => {
    for (const [id, d] of Object.entries(drivers)) if (id !== "a") d.step();
    drivers.a!.step(opts);
  };
  return { sim, scarecrow, me, a: drivers.a!, drivers, combat, tick };
}

const slimeWorld = () => new WorldSim(heights, { spawns: expandCamps([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]) });

describe("魔道士：水槍", () => {
  it("前方の敵に水属性で当たり、敵の動きが遅くなる", () => {
    const { scarecrow, a } = world("mage", skills("mage", { water_lance: 1 }, ["water_lance"]), 6);
    const before = scarecrow.hp;
    a.step({ skill: 1 });
    expect(scarecrow.hp).toBeLessThan(before);
    expect(scarecrow.slowLeft).toBeGreaterThan(0);
    expect(scarecrow.slowMult).toBe(WATER_LANCE_SLOW_MULT);
  });

  it("後ろや横にいる敵には当たらない", () => {
    const { scarecrow, me, a } = world("mage", skills("mage", { water_lance: 1 }, ["water_lance"]), 6);
    // かかしの横へずれて、かかしと逆の向きに撃つ
    me.move.x = SCARECROW_X + 8;
    me.move.facing = Math.PI;
    me.move.autoAim = false;
    const before = scarecrow.hp;
    a.step({ skill: 1 });
    expect(scarecrow.hp).toBe(before);
  });

  it("遅くなった敵は、動きも構えも遅い", () => {
    const sim = slimeWorld();
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 3 }, progress("mage", skills("mage", { water_lance: 1 }, ["water_lance"])));
    const slime = sim.enemies.all()[0]!;
    slime.slowLeft = 5;
    slime.slowMult = 0.5;
    slime.timer = 1;
    sim.tick(TICK_MS);
    expect(slime.timer).toBeCloseTo(1 - SIM_DT * 0.5, 5);
  });
});

describe("魔道士：火の小精霊", () => {
  it("呼ぶと近くの敵を自動で攻撃し、時間がたつと消える", () => {
    const { sim, scarecrow, me, a } = world("mage", skills("mage", { fire_spirit: 1 }, ["fire_spirit"]), 6);
    a.step({ skill: 1 });
    expect(me.tree.mage.spirits.map((s) => s.kind)).toEqual(["fire"]);
    expect(sim.snapshot().find((p) => p.id === "a")!.spirit).toBe(SPIRIT_BIT_FIRE);
    const hp = scarecrow.hp;
    a.wait(3);
    expect(scarecrow.hp).toBeLessThan(hp);
    a.wait(FIRE_SPIRIT_SEC);
    expect(me.tree.mage.spirits).toHaveLength(0);
    expect(sim.snapshot().find((p) => p.id === "a")!.spirit).toBe(0);
    const after = scarecrow.hp;
    a.wait(3);
    expect(scarecrow.hp).toBe(after);
  });

  it("精霊との絆で、精霊のいる時間が延びる", () => {
    const base = world("mage", skills("mage", { fire_spirit: 1 }, ["fire_spirit"]));
    const bond = world("mage", skills("mage", { fire_spirit: 3, spirit_bond: 3 }, ["fire_spirit"]));
    base.a.step({ skill: 1 });
    bond.a.step({ skill: 1 });
    expect(bond.me.tree.mage.spirits[0]!.left).toBeGreaterThan(base.me.tree.mage.spirits[0]!.left * 1.3);
  });
});

describe("魔道士：地の守護精霊", () => {
  it("敵の攻撃を代わりに受け、HP がなくなると消える", () => {
    const sim = slimeWorld();
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 8 }, progress("mage", skills("mage", { earth_spirit: 1 }, ["earth_spirit"])));
    const me = sim.players.get("a")!;
    me.move.mp = 999;
    new Driver(sim, "a").step({ skill: 1 });
    expect(me.tree.mage.spirits[0]!.kind).toBe("earth");
    expect(sim.snapshot().find((p) => p.id === "a")!.spirit).toBe(SPIRIT_BIT_EARTH);
    const combat = (sim as unknown as { combat: PlayerCombat }).combat;
    const slime = sim.enemies.all()[0]!;
    const spiritHp = me.tree.mage.spirits[0]!.hp;
    expect(spiritHp).toBe(Math.round(me.stats.maxHp * EARTH_SPIRIT_HP_RATIO));
    const hp = me.hp;
    combat.enemyHit(slime, "a", 1);
    expect(me.hp).toBe(hp);
    expect(me.tree.mage.spirits[0]!.hp).toBeLessThan(spiritHp);
    // 強い攻撃を受け続けると、精霊が消え、残りは本人が受ける
    for (let i = 0; i < 100 && me.tree.mage.spirits.length > 0; i++) combat.enemyHit(slime, "a", 20);
    expect(me.tree.mage.spirits).toHaveLength(0);
    combat.enemyHit(slime, "a", 20);
    expect(me.hp).toBeLessThan(hp);
  });

  it("近くの敵は、仲間を追っていても、魔道士を狙い直す（2人）", () => {
    const sim = slimeWorld();
    sim.addPlayer("a", { x: FIELD.x + 3, z: FIELD.z + 3 }, progress("mage", skills("mage", { earth_spirit: 1 }, ["earth_spirit"])));
    sim.addPlayer("b", { x: FIELD.x - 3, z: FIELD.z + 3 }, progress("swordsman", learnSkills().skills.swordsman));
    const a = new Driver(sim, "a");
    const slime = sim.enemies.all()[0]!;
    sim.players.get("a")!.move.mp = 999;
    slime.state = "chase";
    slime.targetId = "b";
    a.step({ skill: 1 });
    a.wait(2);
    expect(slime.targetId).toBe("a");
  });

  it("精霊同調：精霊がいる間は、受けるダメージが減る", () => {
    const taken = (attune: boolean): number => {
      const sim = slimeWorld();
      const sk = skills("mage", { fire_spirit: 1, ...(attune ? { spirit_attune: 3 } : {}) }, ["fire_spirit"]);
      sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 20 }, progress("mage", sk));
      const me = sim.players.get("a")!;
      me.move.mp = 999;
      new Driver(sim, "a").step({ skill: 1 });
      const combat = (sim as unknown as { combat: PlayerCombat }).combat;
      const hp = me.hp;
      combat.enemyHit(sim.enemies.all()[0]!, "a", 5);
      return hp - me.hp;
    };
    expect(taken(true)).toBeLessThan(taken(false));
  });
});

describe("魔道士：詠唱短縮", () => {
  it("通常攻撃のあいだの時間が短くなる", () => {
    const left = (castcut: boolean): number => {
      const { me, a } = world("mage", skills("mage", castcut ? { arcane_mastery: 1, element_theory: 3, castcut: 3 } : {}, []), 6);
      a.step({ attack: true });
      return me.move.attackCooldownLeft;
    };
    expect(left(true)).toBeLessThan(left(false));
  });
});

describe("聖職者：祝福の歌（2人）", () => {
  const cleric = skills("cleric", { blessing_song: 1, purify: 1, skill1: 1, skill2: 1 }, ["blessing_song", "purify", "skill1", "skill2"]);

  it("近くの仲間のHPが少しずつ回復し続け、遠くの人には効かない", () => {
    const { me, sim, tick } = world("cleric", cleric, 6, {
      near: { job: "swordsman", dx: 3 },
      far: { job: "swordsman", dx: CLERIC_SUPPORT_RANGE + 4 },
    });
    const near = sim.players.get("near")!;
    const far = sim.players.get("far")!;
    near.hp = 10;
    far.hp = 10;
    me.hp = Math.max(1, me.stats.maxHp - 20);
    tick({ skill: 1 });
    expect(near.tree.cleric.regenLeft).toBeGreaterThan(0);
    expect(far.tree.cleric.regenLeft).toBe(0);
    const hp1 = near.hp;
    for (let i = 0; i < 90; i++) tick();
    expect(near.hp).toBeGreaterThan(hp1);
    expect(far.tree.cleric.regenLeft).toBe(0);
    expect(me.hp).toBeGreaterThan(me.stats.maxHp - 20);
    // 時間が終わると回復も止まる
    for (let i = 0; i < Math.ceil(BLESSING_SEC / SIM_DT); i++) tick();
    const after = near.hp;
    for (let i = 0; i < 60; i++) tick();
    expect(near.hp).toBe(after);
  });

  it("響きの心得で、届く範囲が広がる", () => {
    const sk = skills("cleric", { blessing_song: 1, skill2: 3, resonance: 3 }, ["blessing_song"]);
    const { sim, tick } = world("cleric", sk, 6, { edge: { job: "swordsman", dx: CLERIC_SUPPORT_RANGE + 2 } });
    sim.players.get("edge")!.hp = 10;
    tick({ skill: 1 });
    expect(sim.players.get("edge")!.tree.cleric.regenLeft).toBeGreaterThan(0);
  });

  it("聖なる加護：回復された人は、防御力が上がる", () => {
    const sk = skills("cleric", { blessing_song: 3, mercy: 3, holy_grace: 3 }, ["blessing_song"]);
    const { sim, tick, combat } = world("cleric", sk, 6, { ally: { job: "swordsman", dx: 3 } });
    const ally = sim.players.get("ally")!;
    ally.hp = 10;
    tick({ skill: 1 });
    for (let i = 0; i < 40; i++) tick();
    expect(ally.tree.cleric.graceLeft).toBeGreaterThan(0);
    expect(combat.tree.cleric.defenseMult(ally)).toBeGreaterThan(1);
  });
});

describe("聖職者：浄化の旋律（2人）", () => {
  const cleric = skills("cleric", { blessing_song: 3, purify: 1 }, ["purify"]);

  it("近くの仲間の毒を治し、しばらく毒にかからない", () => {
    const { sim, tick } = world("cleric", cleric, 6, { ally: { job: "swordsman", dx: 3 }, far: { job: "swordsman", dx: CLERIC_SUPPORT_RANGE + 4 } });
    const ally = sim.players.get("ally")!;
    const far = sim.players.get("far")!;
    poisonPlayer(ally);
    poisonPlayer(far);
    expect(ally.poisonLeft).toBeGreaterThan(0);
    tick({ skill: 1 });
    expect(ally.poisonLeft).toBe(0);
    expect(far.poisonLeft).toBeGreaterThan(0);
    // 免疫のあいだは、毒を受けない
    poisonPlayer(ally);
    expect(ally.poisonLeft).toBe(0);
    expect(ally.tree.cleric.immuneLeft).toBeGreaterThan(0);
    for (let i = 0; i < 20 / SIM_DT; i++) tick();
    poisonPlayer(ally);
    expect(ally.poisonLeft).toBeGreaterThan(0);
  });
});

describe("聖職者：行進曲と旋律の連鎖・楽器の心得（2人）", () => {
  it("演奏を続けると効果時間が延び、楽器の心得で強化量が増える", () => {
    const sk = skills("cleric", { blessing_song: 1, skill2: 3, resonance: 3, melody_chain: 3, instrument_mastery: 3 }, ["blessing_song", "skill2"]);
    const { sim, combat, tick } = world("cleric", sk, 6, { ally: { job: "swordsman", dx: 3 } });
    const ally = sim.players.get("ally")!;
    tick({ skill: 1 });
    tick({ skill: 2 });
    expect(ally.marchLeft).toBeGreaterThan(MARCH_SEC * 1.05);
    expect(ally.tree.cleric.marchBoost).toBeGreaterThan(1);
    expect(combat.tree.cleric.marchMult(ally)).toBeGreaterThan(1.2);
  });
});

describe("聖職者：不協和音", () => {
  it("周りの敵の攻撃と防御が下がり、小ダメージを受ける", () => {
    const { scarecrow, a, me, combat } = world("cleric", skills("cleric", { discord: 1 }, ["discord"]), 3);
    const before = scarecrow.hp;
    a.step({ skill: 1 });
    expect(scarecrow.hp).toBeLessThan(before);
    expect(scarecrow.discordLeft).toBeGreaterThan(DISCORD_SEC - 1);
    expect(scarecrow.discordDown).toBeGreaterThan(0);
    // 攻撃力が下がった敵から受けるダメージは小さい
    const enemy = { ...scarecrow, stats: { ...scarecrow.stats, attack: 100, element: "none" as const }, def: { ...scarecrow.def, power: 1 } };
    const hp = me.hp;
    combat.enemyHit(enemy as typeof scarecrow, "a", 1);
    const weakened = hp - me.hp;
    me.hp = hp;
    enemy.discordLeft = 0;
    combat.enemyHit(enemy as typeof scarecrow, "a", 1);
    expect(weakened).toBeLessThan(hp - me.hp);
  });
});
