import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HEIGHTMAP_SIZE, SCARECROW_X, SCARECROW_Z, SIM_DT, newPlayerSave, type HitEvent, type JobId } from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// L3：スキルで当てた攻撃には「skill」の印が付く（client が大きい数字・光を出す）。通常攻撃には付かない

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);

function firstHit(job: JobId, input: { attack?: boolean; skill?: 1 | 2; charge?: number }): HitEvent | undefined {
  const save = newPlayerSave("テスト");
  save.job = job;
  const sim = new WorldSim(heights);
  sim.addPlayer("a", { x: SCARECROW_X, z: SCARECROW_Z - 2 }, new PlayerProgress(learnSkills(save)));
  sim.receiveInputs("a", [{ seq: 1, mx: 0, mz: 0, dodge: false, attack: input.attack ?? false, skill: input.skill, charge: input.charge, aim: true }]);
  for (let i = 0; i < 40; i++) {
    sim.tick(SIM_DT * 1000);
  }
  return sim.takeHits().find((h) => h.targetId === "scarecrow-1");
}

describe("スキルの当たりの印", () => {
  it("通常攻撃には付かない", () => {
    expect(firstHit("gladiator", { attack: true })?.skill).toBeUndefined();
    expect(firstHit("swordsman", { attack: true })?.skill).toBeUndefined();
  });
  it("スキルで当てると付く", () => {
    expect(firstHit("gladiator", { skill: 1 })?.skill).toBe(1);
    expect(firstHit("swordsman", { skill: 2 })?.skill).toBe(1);
  });
  it("火球は、火の属性が付く", () => {
    const h = firstHit("mage", { skill: 1 });
    expect(h?.skill).toBe(1);
    expect(h?.element).toBe("fire");
  });
}); 
