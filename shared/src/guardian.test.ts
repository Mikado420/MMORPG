import { describe, expect, it } from "vitest";
import {
  ARENA,
  BIND_SEC,
  DUNGEON_LAYOUTS,
  GUARDIAN_CAMPS,
  GUARDIAN_RECIPE_BOOKS,
  PILLARS,
  PILLAR_RADIUS,
  RECIPE_DEFS,
  STRUGGLE_SEC,
  barrierOpen,
  behindPillar,
  caveIdFor,
  dungeonMaxPlayers,
  dungeonOfCaveId,
  guardianPhase,
  guardianScale,
  harborLines,
  isGuardianWalkable,
  migrateSave,
  newPlayerSave,
  struggleLeft,
} from "./index.js";

describe("守護神の戦いの場", () => {
  it("D4 の洞窟の番号には「d4-」が付き、6人まで入れる", () => {
    const uuid = "0b9a7c1e-2f3d-4a5b-8c6d-7e8f9a0b1c2d";
    expect(dungeonOfCaveId(caveIdFor("d4", uuid))).toBe("d4");
    expect(dungeonMaxPlayers("d4")).toBe(6);
    expect(dungeonMaxPlayers("d1")).toBe(4);
  });

  it("入口・出口・宝箱・守護神の場所に立て、柱の中には入れない", () => {
    const d4 = DUNGEON_LAYOUTS.d4;
    for (const p of [d4.start, d4.exit, d4.chest, d4.bossExit, GUARDIAN_CAMPS[0]!]) expect(isGuardianWalkable(p.x, p.z)).toBe(true);
    // 入口から広場まで歩いて行ける（参道でつながっている）
    for (let z = d4.start.z; z <= ARENA.z; z += 0.5) expect(isGuardianWalkable(0, z)).toBe(true);
    expect(PILLARS.length).toBe(4);
    for (const p of PILLARS) expect(isGuardianWalkable(p.x, p.z)).toBe(false);
  });
});

describe("段階の切り替わり", () => {
  it("HP 100〜70% は段階1、70〜40% は段階2、40% 以下は段階3", () => {
    expect(guardianPhase(1000, 1000)).toBe(1);
    expect(guardianPhase(701, 1000)).toBe(1);
    expect(guardianPhase(700, 1000)).toBe(2);
    expect(guardianPhase(401, 1000)).toBe(2);
    expect(guardianPhase(400, 1000)).toBe(3);
    expect(guardianPhase(1, 1000)).toBe(3);
  });
});

describe("柱の陰", () => {
  const pillar = PILLARS[0]!;
  // 守護神は広場の真ん中。柱の向こう側（真ん中から見て柱の奥）が陰になる
  const dir = { x: (pillar.x - ARENA.x) / Math.hypot(pillar.x - ARENA.x, pillar.z - ARENA.z), z: (pillar.z - ARENA.z) / Math.hypot(pillar.x - ARENA.x, pillar.z - ARENA.z) };
  const at = (d: number, side = 0) => ({ x: pillar.x + dir.x * d - dir.z * side, z: pillar.z + dir.z * d + dir.x * side });

  it("柱の真後ろは陰、柱の手前や横に離れた所は陰ではない", () => {
    const behind = at(PILLAR_RADIUS + 1);
    expect(behindPillar(ARENA.x, ARENA.z, behind.x, behind.z)).toBe(true);
    const front = at(-(PILLAR_RADIUS + 1));
    expect(behindPillar(ARENA.x, ARENA.z, front.x, front.z)).toBe(false);
    const side = at(PILLAR_RADIUS + 1, PILLAR_RADIUS * 3);
    expect(behindPillar(ARENA.x, ARENA.z, side.x, side.z)).toBe(false);
    expect(behindPillar(ARENA.x, ARENA.z, ARENA.x + 3, ARENA.z - 3)).toBe(false);
  });
});

describe("蔦の拘束", () => {
  it("振りほどくたびに残りが縮み、0 より下にはならない。連打すれば約2.5秒より早くほどける", () => {
    expect(struggleLeft(BIND_SEC)).toBeCloseTo(BIND_SEC - STRUGGLE_SEC);
    expect(struggleLeft(0.05)).toBe(0);
    // 1秒に8回押すと、時間の経過と合わせて 1.5 秒以内にほどける
    let left = BIND_SEC;
    let t = 0;
    while (left > 0) {
      left = struggleLeft(Math.max(0, left - 0.125));
      t += 0.125;
    }
    expect(t).toBeLessThan(1.5);
  });
});

describe("人数による強さ", () => {
  it("1人で 1倍。人数が増えるほど HP・攻撃力が上がり、6人より多くても増えない", () => {
    expect(guardianScale(1)).toEqual({ hp: 1, attack: 1 });
    expect(guardianScale(3).hp).toBeGreaterThan(guardianScale(2).hp);
    expect(guardianScale(3).attack).toBeGreaterThan(1);
    expect(guardianScale(10)).toEqual(guardianScale(6));
  });
});

describe("倒した記録と港の船頭", () => {
  it("守護神の記録（d4）は保存を読み直しても残り、結界は中ボス3体だけで開く", () => {
    const save = newPlayerSave("テスト");
    save.bosses = ["d1", "d2", "d3", "d4"];
    expect(migrateSave(JSON.parse(JSON.stringify(save)), "x")!.bosses).toEqual(["d1", "d2", "d3", "d4"]);
    expect(barrierOpen(["d1", "d2", "d3"])).toBe(true);
    expect(barrierOpen(["d4"])).toBe(false);
  });

  it("レシピ書は守護神の素材で作る鍛冶のレシピ。船頭は倒したあとに航路は準備中と話す", () => {
    for (const id of GUARDIAN_RECIPE_BOOKS) {
      const items = RECIPE_DEFS[id].materials.map((m) => m.item);
      expect(items).toEqual(expect.arrayContaining(["guardian_horn", "guardian_moss_hide", "sanctuary_flower"]));
      expect(RECIPE_DEFS[id].craft).toBe("smithing");
    }
    expect(harborLines(true).join("")).toContain("第2大陸への航路は準備中");
    expect(harborLines(false).join("")).not.toContain("準備中");
  });
});
