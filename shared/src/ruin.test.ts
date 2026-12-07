import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DUNGEON_ENTRANCES,
  DUNGEON_LAYOUTS,
  ENEMY_DEFS,
  HEIGHTMAP_SIZE,
  LAKE_NPCS,
  RECIPE_DEFS,
  RUIN_CORRIDORS,
  RUIN_DOORS,
  RUIN_SWITCHES,
  closedRuinDoors,
  dungeonOfCaveId,
  expandCamps,
  isCaveId,
  isItemId,
  isRuinWalkable,
  isWalkable,
  isWeakPointHit,
  npcSpot,
  ruinSwitchAt,
} from "./index.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const open = RUIN_DOORS.map(() => true);
const d2 = DUNGEON_LAYOUTS.d2;

describe("湖底の遺跡への渡し", () => {
  it("船頭のそばで乗れ、戻ると桟橋のそばの歩ける所に立つ", () => {
    const gate = DUNGEON_ENTRANCES.d2;
    const boatman = npcSpot(LAKE_NPCS.find((n) => n.role === "boatman")!);
    expect(Math.hypot(boatman.x - gate.x, boatman.z - gate.z)).toBeLessThan(0.01);
    expect(isWalkable(heights, gate.returnX, gate.returnZ)).toBe(true);
    expect(Math.hypot(gate.returnX - gate.x, gate.returnZ - gate.z)).toBeLessThan(gate.enterRange);
  });

  it("D2 の洞窟の番号には印が付き、D1 のものと見分けられる", () => {
    const id = "d2-0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d";
    expect(isCaveId(id)).toBe(true);
    expect(dungeonOfCaveId(id)).toBe("d2");
    expect(dungeonOfCaveId("0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d")).toBe("d1");
    for (const bad of ["d2-", "d2-abc", "x2-0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d", "d2-../world"]) expect(isCaveId(bad)).toBe(false);
  });
});

describe("湖底の遺跡の地図", () => {
  it("入口・舟・宝箱・帰り道の光・スイッチ・敵は、扉が開いていれば歩ける所にある", () => {
    for (const p of [d2.start, d2.exit, d2.chest, d2.bossExit, ...RUIN_SWITCHES]) expect(isRuinWalkable(p.x, p.z, open), JSON.stringify(p)).toBe(true);
    for (const s of expandCamps(d2.camps)) expect(isRuinWalkable(s.x, s.z, open), s.id).toBe(true);
  });

  it("閉じた扉は通路をふさぎ、開くと通れる。扉の両側は歩ける", () => {
    const closed = closedRuinDoors();
    for (const d of RUIN_DOORS) {
      expect(isRuinWalkable(d.x, d.z, closed)).toBe(false);
      expect(isRuinWalkable(d.x, d.z, open)).toBe(true);
      // 通路の幅いっぱいにふさいでいる（扉の面にそってずらしても入れない）
      const c = RUIN_CORRIDORS.find((k) => Math.hypot((k.ax + k.bx) / 2 - d.x, (k.az + k.bz) / 2 - d.z) < 1)!;
      const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
      const [nx, nz] = [-(c.bz - c.az) / len, (c.bx - c.ax) / len];
      for (const s of [-1, -0.5, 0.5, 1]) expect(isRuinWalkable(d.x + nx * c.halfWidth * s, d.z + nz * c.halfWidth * s, closed)).toBe(false);
    }
    // 片方だけ開けると、その扉だけ通れる
    expect(isRuinWalkable(RUIN_DOORS[0]!.x, RUIN_DOORS[0]!.z, [true, false])).toBe(true);
    expect(isRuinWalkable(RUIN_DOORS[1]!.x, RUIN_DOORS[1]!.z, [true, false])).toBe(false);
  });

  it("スイッチの上でだけ、そのスイッチの番号になる。扉の手前の側にある", () => {
    RUIN_SWITCHES.forEach((s, i) => expect(ruinSwitchAt(s.x, s.z)).toBe(i));
    expect(ruinSwitchAt(d2.start.x, d2.start.z)).toBe(-1);
    // 1つ目のスイッチは、扉がすべて閉じていても入口から歩いて行ける広間にある
    expect(isRuinWalkable(RUIN_SWITCHES[0]!.x, RUIN_SWITCHES[0]!.z, closedRuinDoors())).toBe(true);
  });

  it("宝箱の中身は知っているアイテム。レシピ書は、最初は使えないレシピ", () => {
    for (const r of d2.chestLoot) expect(isItemId(r.item), r.item).toBe(true);
    for (const id of d2.recipeBooks) expect(RECIPE_DEFS[id].starter, id).toBe(false);
  });
});

describe("遺跡の番人の弱点", () => {
  const def = ENEMY_DEFS.ruin_guardian;

  it("すきのあいだ、背中側から当てたときだけ弱点に当たる", () => {
    // 北（+z）を向いている番人
    expect(isWeakPointHit(def, "recover", 0, 0, 0, 0, -3)).toBe(true);
    expect(isWeakPointHit(def, "recover", 0, 0, 0, 1.5, -3)).toBe(true);
    expect(isWeakPointHit(def, "recover", 0, 0, 0, 0, 3)).toBe(false);
    expect(isWeakPointHit(def, "recover", 0, 0, 0, 3, 0)).toBe(false);
    // すきでなければ、背中でも弱点は出ていない
    for (const act of ["idle", "move", "windup", "dash"] as const) expect(isWeakPointHit(def, act, 0, 0, 0, 0, -3)).toBe(false);
    // 弱点のない敵
    expect(isWeakPointHit(ENEMY_DEFS.ruin_golem, "recover", 0, 0, 0, 0, -3)).toBe(false);
  });
});
