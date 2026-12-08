import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EXT_SKILL_DEFS,
  HEIGHTMAP_SIZE,
  PARRY_COUNTER_POWER,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  SURGE_HP_COST_RATIO,
  expandCamps,
  newPlayerSave,
  type JobId,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 剣士・剣闘士のスキルツリーのスキル：挑発で敵が狙いを変える・受け流しの反撃・HP を削って強くなる技

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
const FIELD = { x: -30, z: -570 };

function progress(job: JobId, level = 30): PlayerProgress {
  const save = learnSkills(newPlayerSave("テスト"));
  save.job = job;
  save.jobs[job].level = level;
  return new PlayerProgress(save);
}

class Driver {
  private seq = 0;
  constructor(
    private sim: WorldSim,
    private id: string,
  ) {}
  step(opts: { skill?: number; attack?: boolean; mx?: number; mz?: number; charge?: number } = {}): void {
    const { skill, attack = false, mx = 0, mz = 0, charge } = opts;
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx, mz, dodge: false, attack, skill, charge, aim: true }]);
    this.sim.tick(TICK_MS);
  }
  wait(sec: number): void {
    for (let i = 0; i < Math.ceil(sec / SIM_DT); i++) this.step();
  }
}

const slimeWorld = () => new WorldSim(heights, { spawns: expandCamps([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]) });

describe("剣士：挑発の構え", () => {
  it("近くの敵の狙いを自分に向け、受けるダメージを減らす", () => {
    const sim = slimeWorld();
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 7 }, progress("swordsman"));
    sim.addPlayer("b", { x: FIELD.x, z: FIELD.z + 3 }, progress("swordsman"));
    const a = new Driver(sim, "a");
    for (let i = 0; i < 10; i++) a.step();
    const slime = sim.enemies.all()[0]!;
    expect(slime.targetId).toBe("b");
    const hp = slime.hp;
    a.step({ skill: 3 });
    expect(slime.targetId).toBe("a");
    expect(slime.hp).toBeLessThan(hp);
    const t = sim.players.get("a")!.tree;
    expect(t.tauntLeft).toBeGreaterThan(0);
    expect(t.cd.provoke).toBeGreaterThan(EXT_SKILL_DEFS.provoke.cooldown - 1);
  });
});

describe("剣士：受け流し", () => {
  it("構えている間に受けた攻撃を防ぎ、敵に反撃する", () => {
    const sim = slimeWorld();
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 2.5 }, progress("swordsman"));
    const a = new Driver(sim, "a");
    const slime = sim.enemies.all()[0]!;
    const maxHp = sim.players.get("a")!.hp;
    a.step({ skill: 4 });
    expect(sim.players.get("a")!.tree.parryLeft).toBeGreaterThan(0);
    const hp = slime.hp;
    let guarded = false;
    for (let i = 0; i < 2 / SIM_DT && !guarded; i++) {
      a.step();
      guarded = sim.takeHits().some((h) => h.targetId === "a" && h.damage === 0);
    }
    expect(guarded).toBe(true);
    expect(sim.players.get("a")!.hp).toBe(maxHp);
    expect(slime.hp).toBeLessThan(hp);
    expect(PARRY_COUNTER_POWER).toBeGreaterThan(1);
    // 構えは1回で終わる
    expect(sim.players.get("a")!.tree.parryLeft).toBe(0);
  });
});

describe("剣闘士：血の昂ぶり", () => {
  const scarecrow = (sim: WorldSim) => sim.enemies.all().find((e) => e.kind === "scarecrow")!;

  it("HP を削って攻撃が上がる。HP は 1 より下がらない", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, progress("gladiator"));
    const a = new Driver(sim, "a");
    const p = sim.players.get("a")!;
    const full = p.hp;
    a.step({ skill: 3 });
    expect(p.hp).toBe(full - Math.round(p.stats.maxHp * SURGE_HP_COST_RATIO));
    expect(p.tree.surgeLeft).toBeGreaterThan(0);
    p.hp = 3;
    p.tree.cd.blood_surge = 0;
    a.step({ skill: 3 });
    expect(p.hp).toBe(1);
  });

  it("昂ぶっている間の通常攻撃は強い", () => {
    const dmg = (surge: boolean): number => {
      const sim = new WorldSim(heights);
      sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, progress("gladiator"));
      const a = new Driver(sim, "a");
      if (surge) a.step({ skill: 3 });
      const before = scarecrow(sim).hp;
      a.step({ attack: true });
      return before - scarecrow(sim).hp;
    };
    expect(dmg(true)).toBeGreaterThan(dmg(false));
  });
});

describe("剣闘士：溜め斬り・兜割り", () => {
  it("溜めた段階が高いほど強く斬る", () => {
    const dmg = (charge: number): number => {
      const sim = new WorldSim(heights);
      sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, progress("gladiator"));
      const target = sim.enemies.all().find((e) => e.kind === "scarecrow")!;
      sim.players.get("a")!.progress.setSkillSlot(0, "charge_slash");
      const before = target.hp;
      new Driver(sim, "a").step({ skill: 1, charge });
      return before - target.hp;
    };
    expect(dmg(2)).toBeGreaterThan(dmg(0));
  });

  it("兜割りは敵の防御を一部無視する", () => {
    const sim = new WorldSim(heights);
    sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, progress("gladiator"));
    const target = sim.enemies.all().find((e) => e.kind === "scarecrow")!;
    sim.players.get("a")!.progress.setSkillSlot(0, "skullsplit");
    const before = target.hp;
    new Driver(sim, "a").step({ skill: 1 });
    expect(target.hp).toBeLessThan(before);
  });
});
