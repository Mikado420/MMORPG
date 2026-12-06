import { describe, expect, it } from "vitest";
import { BUILDINGS, NPCS, NPC_CONFIG, PLAZA_X, PLAZA_Z, pickByQuality } from "./town.js";
import { SPAWN_X, SPAWN_Z, STELE_X, STELE_Z } from "./constants.js";

describe("王都のデータ", () => {
  it("必要な建物がそろっている", () => {
    const kinds = new Set(BUILDINGS.map((b) => b.kind));
    for (const k of ["guild", "smithy", "kitchen", "alchemy", "market", "temple", "house"]) expect(kinds.has(k as never)).toBe(true);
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
  it("建物は出現位置と北門への道（x=0）をふさがない", () => {
    for (const b of BUILDINGS) expect(Math.abs(b.dx) - b.w / 2).toBeGreaterThan(8);
  });
  it("NPC は建物の中に立たない", () => {
    for (const n of NPCS)
      for (const b of BUILDINGS) {
        const inside = Math.abs(n.dx - b.dx) < b.w / 2 + 1 && Math.abs(n.dz - b.dz) < b.d / 2 + 1;
        expect(inside, `${n.id} in ${b.id}`).toBe(false);
      }
    expect(NPC_CONFIG.talkRange).toBeLessThan(NPC_CONFIG.nameRange);
  });
  it("数を減らしても priority 0 は残る", () => {
    expect(pickByQuality(BUILDINGS, 1).length).toBe(BUILDINGS.length);
    const half = pickByQuality(BUILDINGS, 0.5);
    expect(half.length).toBeLessThan(BUILDINGS.length);
    expect(pickByQuality(NPCS, 0).every((n) => n.priority === 0)).toBe(true);
    expect(pickByQuality(NPCS, 0).length).toBeGreaterThanOrEqual(4);
  });
});
