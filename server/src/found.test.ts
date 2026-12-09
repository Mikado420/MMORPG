import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HEIGHTMAP_SIZE, MAP_FIND_RANGE, POIS, SIM_DT, SAVE_VERSION, migrateSave, newPlayerSave } from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 見つけた場所の記録（H4）：近づくと server が記録し、保存に残り、古い保存データは空から始まる

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;
const STATUE = POIS.find((p) => p.look === "statue")!;

describe("見つけた場所", () => {
  it("近づくと記録され、知らせが1回だけ出る。保存にも残る", () => {
    const sim = new WorldSim(heights, { spawns: [] });
    sim.addPlayer("a", { x: STATUE.x, z: STATUE.z + 5 });
    sim.takeSteleUpdates();
    sim.tick(TICK_MS);
    const updates = sim.takeSteleUpdates();
    expect(updates).toHaveLength(1);
    expect(updates[0]!.found).toContain(STATUE.id);
    sim.tick(TICK_MS);
    expect(sim.takeSteleUpdates()).toEqual([]);
    const progress = sim.progressOf("a")!;
    expect(progress.dirty).toBe(true);
    expect(progress.toSave().found).toContain(STATUE.id);
  });

  it("遠いものは記録されない。採取地のような見つける対象でないものも記録されない", () => {
    const progress = new PlayerProgress();
    expect(progress.discover(["sight_999_999", "gather_795_930", "stele_capital", 3 as unknown as string])).toEqual([]);
    expect(progress.dirty).toBe(false);
    expect(progress.discover([STATUE.id, STATUE.id])).toEqual([STATUE.id]);
    expect(progress.discover([STATUE.id])).toEqual([]);
    expect(MAP_FIND_RANGE).toBeGreaterThan(0);
  });

  it("保存と読み込みで残る。古い保存データ（記録なし）は空から始まり、おかしな id は捨てる", () => {
    const progress = new PlayerProgress();
    progress.discover([STATUE.id]);
    const loaded = migrateSave(JSON.parse(JSON.stringify(progress.toSave())))!;
    expect(loaded.found).toEqual([STATUE.id]);
    expect(new PlayerProgress(loaded).foundPlaces()).toEqual([STATUE.id]);
    const old = { ...newPlayerSave("たろう"), version: SAVE_VERSION } as Record<string, unknown>;
    delete old.found;
    expect(migrateSave(old)!.found).toEqual([]);
    expect(migrateSave({ version: SAVE_VERSION, found: [STATUE.id, "x", STATUE.id, 5] })!.found).toEqual([STATUE.id]);
    expect(migrateSave({ version: SAVE_VERSION, found: "all" })!.found).toEqual([]);
  });
});
