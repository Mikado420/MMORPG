import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEIGHTMAP_SIZE,
  NPCS,
  PLAZA_X,
  PLAZA_Z,
  SIM_DT,
  SWORDSMAN_MAX_MP,
  SAVE_VERSION,
  migrateSave,
  newPlayerSave,
  skillResetCost,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { statsWithEquipment } from "./playerSim.js";
import { WorldSim } from "./worldSim.js";

// スキルツリー：上げる・枠にセットする・振り直すのは server が決めて保存する

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

const priest = NPCS.find((n) => n.role === "priest")!;
const PRIEST_SPOT = { x: PLAZA_X + priest.dx, z: PLAZA_Z + priest.dz + 1 };

function setup(level: number, gold = 0, spot = PRIEST_SPOT): { sim: WorldSim; progress: PlayerProgress } {
  const save = newPlayerSave("テスト");
  save.jobs.swordsman.level = level;
  save.gold = gold;
  const progress = new PlayerProgress(save);
  const sim = new WorldSim(heights, { spawns: [] });
  sim.addPlayer("a", spot, progress);
  sim.takeEquipmentUpdates();
  return { sim, progress };
}

const snap = (sim: WorldSim) => sim.snapshot().find((p) => p.id === "a")!;
let seq = 0;
const useSlot = (sim: WorldSim, slot: number) => {
  sim.receiveInputs("a", [{ seq: ++seq, mx: 0, mz: 0.01, dodge: false, skill: slot }]);
  sim.tick(TICK_MS);
};

describe("スキルツリー（server が決める）", () => {
  it("Lv1 はポイントがなく、スキルを上げられず、使えない", () => {
    const { sim } = setup(1);
    expect(sim.skillUp("a", "slash")).toEqual({ ok: false, action: "up", reason: "points" });
    useSlot(sim, 1);
    expect(snap(sim).mp).toBe(SWORDSMAN_MAX_MP);
  });

  it("ポイントを振ると枠に入り、その枠で使える。育て方は保存され、装備の知らせで届く", () => {
    const { sim, progress } = setup(4);
    expect(sim.skillUp("a", "slash")).toMatchObject({ ok: true });
    expect(sim.takeEquipmentUpdates().find(([id]) => id === "a")?.[1].skills.slots[0]).toBe("slash");
    expect(sim.skillUp("a", "thrust")).toMatchObject({ ok: false, reason: "requires" });
    expect(sim.skillUp("a", "slash")).toMatchObject({ ok: true });
    expect(sim.skillUp("a", "thrust")).toMatchObject({ ok: true });
    expect(sim.skillUp("a", "slash")).toMatchObject({ ok: false, reason: "points" });
    expect(sim.skillSlot("a", 3, "slash")).toMatchObject({ ok: true });
    expect(progress.toSave().skills.swordsman).toEqual({ levels: { slash: 2, thrust: 1 }, slots: [null, "thrust", null, "slash"] });
    expect(progress.dirty).toBe(true);
    // 空いた枠では何も出ない。4番の枠で斬り払いが出る
    useSlot(sim, 1);
    expect(snap(sim).skillCount).toBe(0);
    useSlot(sim, 4);
    expect(snap(sim).skillCount).toBe(1);
    expect(snap(sim).lastSkill).toBe(1);
  });

  it("パッシブを上げると強さが上がる", () => {
    const { sim } = setup(6);
    const progress = sim.progressOf("a")!;
    const atk = statsWithEquipment(progress).attack;
    expect(sim.skillUp("a", "sword_mastery")).toMatchObject({ ok: true });
    expect(statsWithEquipment(progress).attack).toBeGreaterThan(atk);
    expect(progress.jobSkills().slots).toEqual([null, null, null, null]);
  });

  it("振り直しは神官の近くで、レベル×20G を払うと全部戻る。お金が足りない・遠いとできない", () => {
    const cost = skillResetCost(5);
    const poor = setup(5, cost - 1);
    poor.sim.skillUp("a", "slash");
    expect(poor.sim.skillReset("a")).toMatchObject({ ok: false, reason: "gold" });

    const far = setup(5, cost, { x: PLAZA_X + 60, z: PLAZA_Z + 60 });
    far.sim.skillUp("a", "slash");
    expect(far.sim.skillReset("a")).toMatchObject({ ok: false, reason: "far" });

    const { sim, progress } = setup(5, cost + 5);
    expect(sim.skillReset("a")).toMatchObject({ ok: false, reason: "empty" });
    sim.skillUp("a", "slash");
    sim.skillUp("a", "sword_mastery");
    expect(sim.skillReset("a")).toEqual({ ok: true, action: "reset", cost });
    expect(progress.gold).toBe(5);
    expect(progress.jobSkills()).toEqual({ levels: {}, slots: [null, null, null, null] });
  });

  it("斬り払い・踏み込み斬りを覚えた剣士 Lv10 は、1番・2番の枠で使える", () => {
    const save = migrateSave({ version: SAVE_VERSION, job: "swordsman", jobs: { swordsman: { level: 10, exp: 0 } }, skills: { swordsman: { levels: { slash: 2, thrust: 1 }, slots: ["slash", "thrust", null, null] } } })!;
    const sim = new WorldSim(heights, { spawns: [] });
    sim.addPlayer("a", PRIEST_SPOT, new PlayerProgress(save));
    useSlot(sim, 2);
    expect(snap(sim)).toMatchObject({ skillCount: 1, lastSkill: 2 });
  });
});
