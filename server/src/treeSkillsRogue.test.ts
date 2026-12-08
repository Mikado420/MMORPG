import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ENEMY_POISON_SEC,
  GALE_DISTANCE,
  HEIGHTMAP_SIZE,
  SCARECROW_X,
  SCARECROW_Z,
  SIM_DT,
  TRAP_ROOT_SEC,
  expandCamps,
  newPlayerSave,
  type JobId,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 盗賊・狩人のスキルツリーのスキル：隠密中は敵に見つからない・毒・罠が置いた場所で発動する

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
  step(opts: { skill?: number; attack?: boolean; charge?: number } = {}): void {
    const { skill, attack = false, charge } = opts;
    this.sim.receiveInputs(this.id, [{ seq: ++this.seq, mx: 0, mz: 0, dodge: false, attack, skill, charge, aim: true }]);
    this.sim.tick(TICK_MS);
  }
  wait(sec: number): void {
    for (let i = 0; i < Math.ceil(sec / SIM_DT); i++) this.step();
  }
}

const slimeWorld = () => new WorldSim(heights, { spawns: expandCamps([{ kind: "slime", level: 1, ...FIELD, count: 1, spread: 0 }]) });
const scarecrowWorld = (job: JobId, dz = 2) => {
  const sim = new WorldSim(heights);
  sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - dz }, progress(job));
  const scarecrow = sim.enemies.all().find((e) => e.kind === "scarecrow")!;
  return { sim, scarecrow, a: new Driver(sim, "a"), me: sim.players.get("a")! };
};

describe("盗賊：隠密", () => {
  it("隠密中は敵に見つからず、追っていた敵も狙いを外す", () => {
    const sim = slimeWorld();
    sim.addPlayer("a", { x: FIELD.x, z: FIELD.z + 3 }, progress("thief"));
    const a = new Driver(sim, "a");
    const slime = sim.enemies.all()[0]!;
    a.wait(0.3);
    expect(slime.targetId).toBe("a");
    a.step({ skill: 3 });
    a.wait(0.5);
    expect(sim.players.get("a")!.tree.rogue.stealthLeft).toBeGreaterThan(0);
    expect(slime.targetId).toBeNull();
    const hp = sim.players.get("a")!.hp;
    a.wait(2);
    expect(slime.targetId).toBeNull();
    expect(sim.players.get("a")!.hp).toBe(hp);
  });

  it("攻撃すると隠密が解け、その最初の一撃は大きい", () => {
    const dmg = (stealth: boolean): number => {
      const { sim, scarecrow, a, me } = scarecrowWorld("thief");
      if (stealth) {
        a.step({ skill: 3 });
        expect(me.tree.rogue.stealthLeft).toBeGreaterThan(0);
      }
      const before = scarecrow.hp;
      a.step({ attack: true });
      if (stealth) expect(me.tree.rogue.stealthLeft).toBe(0);
      sim.takeHits();
      return before - scarecrow.hp;
    };
    expect(dmg(true)).toBeGreaterThan(dmg(false) * 1.5);
  });
});

describe("盗賊：毒刃", () => {
  it("当てた敵が毒になり、攻撃しなくても削れていく", () => {
    const { scarecrow, a, me } = scarecrowWorld("thief");
    a.step({ skill: 4 });
    expect(me.tree.rogue.poisonBladeLeft).toBeGreaterThan(0);
    a.step({ attack: true });
    expect(scarecrow.poisonLeft).toBeGreaterThan(ENEMY_POISON_SEC - 1);
    const hp = scarecrow.hp;
    a.wait(2.5);
    expect(scarecrow.hp).toBeLessThan(hp);
  });
});

describe("盗賊：疾風斬", () => {
  it("駆け抜けて、通り道の敵に当てる", () => {
    const { scarecrow, a, me } = scarecrowWorld("thief", 4);
    me.progress.setSkillSlot(0, "gale");
    const z0 = me.move.z;
    const before = scarecrow.hp;
    a.step({ skill: 1 });
    expect(me.move.z - z0).toBeGreaterThan(GALE_DISTANCE * 0.5);
    expect(scarecrow.hp).toBeLessThan(before);
  });
});

describe("狩人：設置罠", () => {
  it("置いた場所を敵が踏むと、動けなくなってダメージを受ける", () => {
    const { sim, scarecrow, a, me } = scarecrowWorld("hunter", 1);
    me.progress.setSkillSlot(0, "trap");
    // 敵から離れた場所に置いても発動しない
    me.move.z = SCARECROW_Z - 20;
    a.step({ skill: 1 });
    expect(me.tree.rogue.traps).toHaveLength(1);
    a.wait(0.3);
    expect(me.tree.rogue.traps).toHaveLength(1);
    expect(scarecrow.rootLeft).toBe(0);
    // 敵のそばに置くと、すぐ発動して消える
    me.move.z = SCARECROW_Z - 1;
    me.tree.cd.trap = 0;
    const hp = scarecrow.hp;
    a.step({ skill: 1 });
    a.step();
    expect(scarecrow.rootLeft).toBeGreaterThan(TRAP_ROOT_SEC - 1);
    expect(scarecrow.hp).toBeLessThan(hp);
    expect(sim.players.get("a")!.tree.rogue.traps).toHaveLength(1);
  });

  it("罠は最大2個まで", () => {
    const { a, me } = scarecrowWorld("hunter", 20);
    me.progress.setSkillSlot(0, "trap");
    for (let i = 0; i < 3; i++) {
      me.tree.cd.trap = 0;
      a.step({ skill: 1 });
    }
    expect(me.tree.rogue.traps).toHaveLength(2);
  });
});

describe("狩人：狙い撃ち・弱点射抜き・拡散射撃", () => {
  it("溜めた段階が高いほど強い", () => {
    const dmg = (charge: number): number => {
      const { scarecrow, a, me } = scarecrowWorld("hunter", 6);
      me.progress.setSkillSlot(0, "aimed_shot");
      const before = scarecrow.hp;
      a.step({ skill: 1, charge });
      return before - scarecrow.hp;
    };
    expect(dmg(2)).toBeGreaterThan(dmg(0));
    expect(dmg(0)).toBeGreaterThan(0);
  });

  it("拡散射撃は近くの敵に何本も当たる", () => {
    const { scarecrow, a, me } = scarecrowWorld("hunter", 3);
    me.progress.setSkillSlot(0, "spread_shot");
    const before = scarecrow.hp;
    a.step({ skill: 1 });
    expect(scarecrow.hp).toBeLessThan(before);
  });
});
