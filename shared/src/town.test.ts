import { describe, expect, it } from "vitest";
import { BUILDINGS, NPCS, NPC_CONFIG, PLAZA_X, PLAZA_Z, npcSpot, pickByQuality } from "./town.js";
import { SPAWN_X, SPAWN_Z, STELE_X, STELE_Z } from "./constants.js";

describe("王都のデータ", () => {
  it("必要な建物がそろっている（露店は10軒ほど）", () => {
    const kinds = new Set(BUILDINGS.map((b) => b.kind));
    for (const k of ["guild", "smithy", "kitchen", "alchemy", "market", "temple"]) expect(kinds.has(k as never)).toBe(true);
    expect(BUILDINGS.filter((b) => b.kind === "market").length).toBeGreaterThanOrEqual(8);
  });
  it("NPC に名前と言葉があり、重複がない", () => {
    expect(new Set(NPCS.map((n) => n.id)).size).toBe(NPCS.length);
    for (const n of NPCS) {
      expect(n.name.length).toBeGreaterThan(0);
      expect(n.lines.length).toBeGreaterThan(0);
    }
    for (const role of ["receptionist", "smith", "priest"]) expect(NPCS.some((n) => n.role === role)).toBe(true);
  });
  it("噴水は出現位置の北、石碑はその近く", () => {
    expect(PLAZA_Z).toBeGreaterThan(SPAWN_Z);
    expect(Math.hypot(PLAZA_X - STELE_X, PLAZA_Z - STELE_Z)).toBeLessThan(20);
    expect(Math.hypot(PLAZA_X - SPAWN_X, PLAZA_Z - SPAWN_Z)).toBeGreaterThan(10);
  });
  it("仕事のある NPC は、自分の建物の近くに立つ", () => {
    const near = (role: string, id: string) => {
      const n = NPCS.find((x) => x.role === role)!;
      const bd = BUILDINGS.find((x) => x.id === id)!;
      return Math.hypot(npcSpot(n).x - (PLAZA_X + bd.dx), npcSpot(n).z - (PLAZA_Z + bd.dz));
    };
    expect(near("receptionist", "guild")).toBeLessThan(16);
    expect(near("priest", "temple")).toBeLessThan(16);
    expect(near("smith", "smithy")).toBeLessThan(14);
    expect(near("cook", "kitchen")).toBeLessThan(14);
    expect(near("alchemist", "alchemy")).toBeLessThan(14);
    expect(NPC_CONFIG.talkRange).toBeLessThan(NPC_CONFIG.nameRange);
  });
  it("数を減らしても priority 0 は残る", () => {
    expect(pickByQuality(NPCS, 0).every((n) => n.priority === 0)).toBe(true);
    expect(pickByQuality(NPCS, 0).length).toBeGreaterThanOrEqual(4);
  });
});
