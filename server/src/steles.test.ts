import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HEIGHTMAP_SIZE, SIM_DT, STELES, SAVE_VERSION, migrateSave, newPlayerSave } from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 転移の石碑：触れると覚え、覚えた石碑の間を移動できる

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
const FARM = STELES.farm;
const CAPITAL = STELES.capital;

/** 敵のいない部屋 */
function emptySim(): WorldSim {
  return new WorldSim(heights, { spawns: [] });
}

const pos = (sim: WorldSim, id: string) => sim.snapshot().find((p) => p.id === id)!;

describe("転移の石碑", () => {
  it("入室したときは王都の石碑だけを知っている（入室の知らせに入る）", () => {
    const sim = emptySim();
    sim.addPlayer("a");
    expect(sim.takeSteleUpdates()).toEqual([{ id: "a", known: ["capital"], bosses: [], found: [] }]);
    expect(sim.takeSteleUpdates()).toEqual([]);
  });

  it("入室の知らせに、中ボスを倒した記録も入る（聖域の結界の先読みに使う）", () => {
    const sim = emptySim();
    const progress = new PlayerProgress();
    progress.recordBoss("d2");
    sim.addPlayer("a", undefined, progress);
    expect(sim.takeSteleUpdates()).toEqual([{ id: "a", known: ["capital"], bosses: ["d2"], found: [] }]);
  });

  it("知らない石碑へは移れない", () => {
    const sim = emptySim();
    sim.addPlayer("a", { x: CAPITAL.arriveX, z: CAPITAL.arriveZ });
    expect(sim.warp("a", "farm")).toEqual({ ok: false, reason: "unknown" });
    expect(sim.warp("a", "moon")).toEqual({ ok: false, reason: "unknown" });
    expect(sim.warp("nobody", "farm")).toBeNull();
  });

  it("農村の石碑に近づくと覚え、知らせが1回だけ出る。保存にも残る", () => {
    const sim = emptySim();
    sim.addPlayer("a", { x: FARM.arriveX, z: FARM.arriveZ - 6 });
    sim.takeSteleUpdates();
    let seq = 0;
    for (let i = 0; i < 60; i++) {
      sim.receiveInputs("a", [{ seq: ++seq, mx: 0, mz: 1, dodge: false }]);
      sim.tick(TICK_MS);
      if (Math.hypot(pos(sim, "a").x - FARM.x, pos(sim, "a").z - FARM.z) < 2) break;
    }
    expect(sim.takeSteleUpdates()).toEqual([{ id: "a", known: ["capital", "farm"], bosses: [], found: [], learned: "farm" }]);
    sim.tick(TICK_MS);
    expect(sim.takeSteleUpdates()).toEqual([]);
    const progress = sim.progressOf("a")!;
    expect(progress.dirty).toBe(true);
    const saved = migrateSave(JSON.parse(JSON.stringify(progress.toSave())))!;
    expect(saved.steles).toEqual(["capital", "farm"]);
  });

  it("覚えた石碑どうしを行き来できる。着くのは石碑の前", () => {
    const save = newPlayerSave("旅人");
    save.steles = ["capital", "farm"];
    const sim = emptySim();
    sim.addPlayer("a", { x: CAPITAL.arriveX, z: CAPITAL.arriveZ }, new PlayerProgress(save));
    expect(sim.warp("a", "farm")).toEqual({ ok: true, to: "farm" });
    expect(pos(sim, "a")).toMatchObject({ x: FARM.arriveX, z: FARM.arriveZ });
    expect(sim.warp("a", "farm")).toEqual({ ok: false, reason: "same" });
    expect(sim.warp("a", "capital")).toEqual({ ok: true, to: "capital" });
    expect(pos(sim, "a")).toMatchObject({ x: CAPITAL.arriveX, z: CAPITAL.arriveZ });
  });

  it("湖畔の村の石碑に触れると覚え、王都から移動できる。古い記録（湖の石碑がない）もそのまま読める", () => {
    const LAKE = STELES.lake;
    const sim = emptySim();
    sim.addPlayer("a", { x: LAKE.arriveX, z: LAKE.arriveZ });
    sim.takeSteleUpdates();
    sim.teleport("a", LAKE.x + 1, LAKE.z);
    sim.tick(TICK_MS);
    expect(sim.takeSteleUpdates()).toEqual([{ id: "a", known: ["capital", "lake"], bosses: [], found: [], learned: "lake" }]);
    sim.teleport("a", CAPITAL.arriveX, CAPITAL.arriveZ);
    expect(sim.warp("a", "lake")).toEqual({ ok: true, to: "lake" });
    expect(pos(sim, "a")).toMatchObject({ x: LAKE.arriveX, z: LAKE.arriveZ });
    expect(migrateSave({ version: SAVE_VERSION, steles: ["capital", "farm"] })!.steles).toEqual(["capital", "farm"]);
    expect(migrateSave({ version: SAVE_VERSION, steles: ["lake", "capital"] })!.steles).toEqual(["capital", "lake"]);
  });

  it("石碑から遠い所・倒れている間は移れない", () => {
    const save = newPlayerSave("旅人");
    save.steles = ["capital", "farm"];
    const sim = emptySim();
    sim.addPlayer("a", { x: CAPITAL.arriveX + 20, z: CAPITAL.arriveZ }, new PlayerProgress(save));
    expect(sim.warp("a", "farm")).toEqual({ ok: false, reason: "far" });
    sim.addPlayer("b", { x: CAPITAL.arriveX, z: CAPITAL.arriveZ }, new PlayerProgress(save));
    sim.setHp("b", 0);
    expect(sim.warp("b", "farm")).toEqual({ ok: false, reason: "dead" });
  });

  it("移ったあとの入力は、着いた所から続く", () => {
    const save = newPlayerSave("旅人");
    save.steles = ["capital", "farm"];
    const sim = emptySim();
    sim.addPlayer("a", { x: CAPITAL.arriveX, z: CAPITAL.arriveZ }, new PlayerProgress(save));
    sim.warp("a", "farm");
    sim.receiveInputs("a", [{ seq: 1, mx: 1, mz: 0, dodge: false }]);
    sim.tick(TICK_MS);
    const p = pos(sim, "a");
    expect(p.x).toBeGreaterThan(FARM.arriveX);
    expect(Math.abs(p.z - FARM.arriveZ)).toBeLessThan(0.5);
  });
});
