import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COOK_BUFF_SEC,
  COOK_GAUGE_SPREAD,
  COOK_ZONE_CENTER,
  COOK_ZONE_HALF,
  DISH_DEFS,
  HEIGHTMAP_SIZE,
  NPCS,
  PLAZA_X,
  PLAZA_Z,
  buffRegenMult,
  cookCueScore,
  dishItemId,
  migrateSave,
  minCookSec,
  newPlayerSave,
  withBuff,
} from "@mmorpg/shared";
import { PlayerProgress } from "./playerProgress.js";
import { statsWithEquipment } from "./playerSim.js";
import { WorldSim } from "./worldSim.js";

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const cook = NPCS.find((n) => n.role === "cook")!;
const COOK_SPOT = { x: PLAZA_X + cook.dx, z: PLAZA_Z + cook.dz + 1 };
const SKEWER = DISH_DEFS.meat_skewer;
const PERFECT = (n: number): number[] => Array.from({ length: n }, () => 100);

function cooker(level = 1, sets = 10): PlayerProgress {
  const save = newPlayerSave("料理人");
  save.crafts.cooking = { level, exp: 0 };
  const p = new PlayerProgress(save);
  for (const m of SKEWER.materials) p.addItem(m.item, m.count * sets);
  return p;
}

describe("料理の点数・品質", () => {
  it("適正の範囲なら満点、離れるほど下がり、遠すぎる・入れ損ねは 0 点", () => {
    expect(cookCueScore(COOK_ZONE_CENTER)).toBe(100);
    expect(cookCueScore(COOK_ZONE_CENTER + COOK_ZONE_HALF)).toBe(100);
    const mid = cookCueScore(COOK_ZONE_CENTER + COOK_ZONE_HALF + (COOK_GAUGE_SPREAD - COOK_ZONE_HALF) / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
    expect(cookCueScore(COOK_ZONE_CENTER + COOK_GAUGE_SPREAD)).toBe(0);
    expect(cookCueScore(null)).toBe(0);
  });

  it("品質は成績の平均で決まり、料理のレベルが上限になる（鍛冶と同じ決まり）", () => {
    const p = cooker(1);
    const out = p.finishCook("meat_skewer", 2, PERFECT(SKEWER.cues));
    expect(out).toMatchObject({ ok: true, count: 2, raw: 5, quality: 1, capped: true });
    expect(p.count(dishItemId("meat_skewer", 1))).toBe(2);
    const high = cooker(14);
    expect(high.finishCook("meat_skewer", 1, PERFECT(SKEWER.cues))).toMatchObject({ ok: true, quality: 5 });
    const low = cooker(14);
    expect(low.finishCook("meat_skewer", 1, [0, 0, 0])).toMatchObject({ ok: true, quality: 1 });
  });

  it("素材が足りない・レベルが足りないときは作らない", () => {
    expect(cooker(1, 0).finishCook("meat_skewer", 1, PERFECT(3))).toEqual({ ok: false, reason: "no_material" });
    const p = cooker(1);
    for (const m of DISH_DEFS.boar_stew.materials) p.addItem(m.item, m.count);
    expect(p.checkCook("boar_stew", 1)).toBe("level");
    expect(p.checkCook("nothing", 1)).toBe("unknown_recipe");
    expect(p.checkCook("meat_skewer", 11)).toBe("bad_count");
  });
});

describe("料理の効き目", () => {
  const eaten = (item = dishItemId("meat_skewer", 3)) => {
    const p = cooker();
    p.addItem(item, 3);
    expect(p.eat(item)).toBe(true);
    return p;
  };

  it("食べると強さが上がり、料理は1つ減る。新しく食べると入れ替わる", () => {
    const base = statsWithEquipment(new PlayerProgress(newPlayerSave("x")));
    const p = eaten();
    expect(p.count(dishItemId("meat_skewer", 3))).toBe(2);
    expect(statsWithEquipment(p).attack).toBeGreaterThan(base.attack);
    p.addItem(dishItemId("fish_soup", 1), 1);
    expect(p.eat(dishItemId("fish_soup", 1))).toBe(true);
    const now = statsWithEquipment(p);
    expect(now.attack).toBe(base.attack);
    expect(now.defense).toBeGreaterThan(base.defense);
    expect(p.currentBuff()).toMatchObject({ dish: "fish_soup", quality: 1, left: COOK_BUFF_SEC });
  });

  it("持っていない料理は食べられない。品質が高いほど強い", () => {
    expect(cooker().eat(dishItemId("meat_skewer", 1))).toBe(false);
    const s = statsWithEquipment(new PlayerProgress(newPlayerSave("x")));
    const low = withBuff(s, { dish: "boar_stew", quality: 1, left: 10 });
    const high = withBuff(s, { dish: "boar_stew", quality: 5, left: 10 });
    expect(high.maxHp).toBeGreaterThan(low.maxHp);
    expect(low.maxHp).toBeGreaterThan(s.maxHp);
    expect(buffRegenMult({ dish: "shell_porridge", quality: 1, left: 10 })).toBeGreaterThan(1);
    expect(buffRegenMult({ dish: "meat_skewer", quality: 1, left: 10 })).toBe(1);
  });

  it("10分で切れる", () => {
    const p = eaten();
    expect(p.tickBuff(COOK_BUFF_SEC - 1)).toBe(false);
    expect(p.currentBuff()).not.toBeNull();
    expect(p.tickBuff(1)).toBe(true);
    expect(p.currentBuff()).toBeNull();
  });

  it("ログアウト中は時間が減らない（保存して読み直しても残り時間のまま）", () => {
    const p = eaten();
    p.tickBuff(100);
    const loaded = new PlayerProgress(migrateSave(JSON.parse(JSON.stringify(p.toSave())))!);
    expect(loaded.currentBuff()).toMatchObject({ dish: "meat_skewer", left: COOK_BUFF_SEC - 100 });
    // 部屋に入っていない（tickBuff を呼ばない）あいだは減らない
    expect(loaded.currentBuff()!.left).toBe(COOK_BUFF_SEC - 100);
  });

  it("古い保存データ（料理の欄がない）は、料理のレベル1・効き目なしで読める", () => {
    const old = JSON.parse(JSON.stringify(newPlayerSave("古い人"))) as Record<string, unknown>;
    delete old.buff;
    old.crafts = { smithing: { level: 3, exp: 5 } };
    const save = migrateSave(old)!;
    expect(save.crafts.smithing.level).toBe(3);
    expect(save.crafts.cooking).toEqual({ level: 1, exp: 0 });
    expect(save.buff).toBeNull();
  });
});

describe("料理のミニゲーム（WorldSim：場所・時間・食べる）", () => {
  const setup = (at = COOK_SPOT) => {
    let now = 1_000_000;
    const sim = new WorldSim(heights, { now: () => now });
    const progress = cooker();
    sim.addPlayer("a", at, progress);
    return { sim, progress, wait: (sec: number) => (now += sec * 1000) };
  };

  it("料理人の近くで始め、十分な時間をかけて送ると作れる。食べると効き、時間で切れる", () => {
    const { sim, progress, wait } = setup();
    expect(sim.cookStart("a", "meat_skewer", 2)).toEqual({ ok: true, recipe: "meat_skewer", count: 2, cues: SKEWER.cues });
    wait(minCookSec(SKEWER.cues) + 0.5);
    expect(sim.cookFinish("a", PERFECT(SKEWER.cues))).toMatchObject({ ok: true, count: 2 });
    const item = dishItemId("meat_skewer", 1);
    expect(progress.count(item)).toBe(2);
    expect(sim.useItem("a", item)).toBe(true);
    expect(progress.count(item)).toBe(1);
    expect(progress.currentBuff()?.dish).toBe("meat_skewer");
    // 10分ぶん時間が進むと切れる
    for (let t = 0; t < COOK_BUFF_SEC + 1; t += 1) sim.tick(1000);
    expect(progress.currentBuff()).toBeNull();
  });

  it("遠い・短すぎる時間・始めていないときは作らない", () => {
    const far = setup({ x: PLAZA_X, z: PLAZA_Z - 30 });
    expect(far.sim.cookStart("a", "meat_skewer", 1)).toEqual({ ok: false, reason: "far" });
    const { sim, progress, wait } = setup();
    expect(sim.cookFinish("a", PERFECT(3))).toEqual({ ok: false, reason: "no_session" });
    sim.cookStart("a", "meat_skewer", 1);
    wait(0.5);
    expect(sim.cookFinish("a", PERFECT(3))).toEqual({ ok: false, reason: "too_fast" });
    expect(progress.count("beast_meat")).toBe(20);
  });
});
