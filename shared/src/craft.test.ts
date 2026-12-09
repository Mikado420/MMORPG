import { describe, expect, it } from "vitest";
import {
  CRAFT_GAP_SEC,
  CRAFT_MAX_BATCH,
  CRAFT_PERFECT_SEC,
  CRAFT_QUALITY_CAP_LEVEL,
  CRAFT_QUALITY_MIN_AVG,
  CRAFT_READY_SEC,
  CRAFT_RINGS_MAX,
  CRAFT_RINGS_MIN,
  CRAFT_RING_SEC,
  CRAFT_RING_TARGET_SEC,
  CRAFT_SCORE_MAX,
  CRAFT_TIME_SLACK_SEC,
  CRAFT_WINDOW_SEC,
  EQUIP_DEFS,
  EQUIP_MAX_QUALITY,
  MAX_LEVEL,
  RECIPE_DEFS,
  RECIPE_IDS,
  averageScore,
  craftExp,
  craftMaterials,
  craftQuality,
  earliestHitSec,
  isRecipeKnown,
  minCraftSec,
  qualityCap,
  rawQuality,
  ringScore,
  validScores,
  type RecipeDef,
} from "./index.js";

describe("レシピ", () => {
  it("レシピは青銅の剣・旅人の革鎧、風車の丘の素材の2つ、洞窟・遺跡・根の迷宮のレシピ書の2つずつと守護神の1つ（と、上位の武器）。レシピ書のものだけ最初は使えず、リングの回数は 3〜5", () => {
    const books = ["horn_sword", "bone_armor", "guardian_staff", "stone_armor", "spore_sword", "bark_armor", "moss_hide_armor"];
    const base = [...books, "copper_sword", "hide_armor", "leather_armor", "tusk_sword"];
    expect(base.every((id) => (RECIPE_IDS as string[]).includes(id))).toBe(true);
    for (const id of RECIPE_IDS) {
      const def = RECIPE_DEFS[id];
      const isNewWeapon = !base.includes(id);
      if (!isNewWeapon) expect(def.starter, id).toBe(!books.includes(id));
      expect(def.rings).toBeGreaterThanOrEqual(CRAFT_RINGS_MIN);
      expect(def.rings).toBeLessThanOrEqual(CRAFT_RINGS_MAX);
      expect(EQUIP_DEFS[def.result]).toBeDefined();
      expect(def.materials.length).toBeGreaterThan(0);
    }
    expect(EQUIP_DEFS.copper_sword.slot).toBe("weapon");
    expect(EQUIP_DEFS.leather_armor.slot).toBe("armor");
  });

  it("作った装備は、最初の装備より強い。丘の素材で作るものは、さらに強い", () => {
    expect(EQUIP_DEFS.copper_sword.attack).toBeGreaterThan(EQUIP_DEFS.wood_sword.attack);
    expect(EQUIP_DEFS.leather_armor.defense).toBeGreaterThan(EQUIP_DEFS.cloth_clothes.defense);
    expect(EQUIP_DEFS.tusk_sword.attack).toBeGreaterThan(EQUIP_DEFS.copper_sword.attack);
    expect(EQUIP_DEFS.hide_armor.defense).toBeGreaterThan(EQUIP_DEFS.leather_armor.defense);
  });

  it("丘のレシピは丘の素材を使う。王牙の剣はキングボアの大牙が要る", () => {
    const hill = ["beast_fang", "boar_meat", "hard_hide", "crude_iron", "boar_king_tusk"];
    for (const id of ["tusk_sword", "hide_armor"] as const) {
      expect(RECIPE_DEFS[id].materials.some((m) => hill.includes(m.item)), id).toBe(true);
    }
    expect(RECIPE_DEFS.tusk_sword.materials.map((m) => m.item)).toContain("boar_king_tusk");
  });

  it("レシピ書の枠：最初から使えるものは常に見え、そうでないものは覚えるまで見えない", () => {
    const secret: RecipeDef = { ...RECIPE_DEFS.copper_sword, id: "copper_sword", starter: false };
    const defs = { secret, open: RECIPE_DEFS.leather_armor };
    expect(isRecipeKnown("open", [], defs)).toBe(true);
    expect(isRecipeKnown("secret", [], defs)).toBe(false);
    expect(isRecipeKnown("secret", ["secret"], defs)).toBe(true);
    expect(isRecipeKnown("unknown", ["unknown"], defs)).toBe(false);
    expect(isRecipeKnown("toString", [], defs)).toBe(false);
    expect(isRecipeKnown("copper_sword", [])).toBe(true);
  });
});

describe("リングの点数", () => {
  it("目印に重なった瞬間は満点。ずれるほど下がり、窓の外は 0 点", () => {
    expect(ringScore(CRAFT_RING_TARGET_SEC)).toBe(CRAFT_SCORE_MAX);
    expect(ringScore(CRAFT_RING_TARGET_SEC + CRAFT_PERFECT_SEC)).toBe(CRAFT_SCORE_MAX);
    expect(ringScore(CRAFT_RING_TARGET_SEC - CRAFT_PERFECT_SEC)).toBe(CRAFT_SCORE_MAX);
    expect(ringScore(CRAFT_RING_TARGET_SEC + CRAFT_WINDOW_SEC)).toBe(0);
    expect(ringScore(CRAFT_RING_TARGET_SEC - CRAFT_WINDOW_SEC)).toBe(0);
    expect(ringScore(0)).toBe(0);
    expect(ringScore(CRAFT_RING_SEC)).toBeLessThan(CRAFT_SCORE_MAX);
    const a = ringScore(CRAFT_RING_TARGET_SEC + 0.1);
    const b = ringScore(CRAFT_RING_TARGET_SEC + 0.2);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(0);
    // 早すぎても遅すぎても同じだけ下がる
    expect(ringScore(CRAFT_RING_TARGET_SEC - 0.15)).toBe(ringScore(CRAFT_RING_TARGET_SEC + 0.15));
  });

  it("叩かなかった・おかしな時刻は 0 点", () => {
    expect(ringScore(null)).toBe(0);
    expect(ringScore(NaN)).toBe(0);
    expect(ringScore(Infinity)).toBe(0);
  });

  it("リングは、目印の時刻より先に縮みきる", () => {
    expect(CRAFT_RING_TARGET_SEC + CRAFT_WINDOW_SEC).toBeLessThanOrEqual(CRAFT_RING_SEC + 1e-9);
  });
});

describe("品質の決まり方", () => {
  it("平均点で ★1〜5 が決まる（境目ちょうどは上の品質）", () => {
    expect(rawQuality([0, 0, 0])).toBe(1);
    CRAFT_QUALITY_MIN_AVG.forEach((min, i) => {
      expect(rawQuality([min, min, min])).toBe(i + 1);
      if (min > 0) expect(rawQuality([min - 1, min - 1, min - 1])).toBe(i);
    });
    expect(rawQuality([100, 100, 100, 100])).toBe(EQUIP_MAX_QUALITY);
  });

  it("平均点は、リング1回ごとの平均", () => {
    expect(averageScore([100, 50, 0])).toBe(50);
    expect(averageScore([])).toBe(0);
    // 平均が 90 なら、1回だけ低くても上の品質に届く
    expect(rawQuality([100, 100, 100, 60])).toBe(5);
    expect(rawQuality([100, 100, 100, 59])).toBe(4);
  });

  it("品質の上限は生産レベルで決まり、レベルが上がるほど上がる", () => {
    expect(qualityCap(1)).toBe(1);
    CRAFT_QUALITY_CAP_LEVEL.forEach((lv, i) => {
      expect(qualityCap(lv)).toBe(i + 1);
      if (lv > 1) expect(qualityCap(lv - 1)).toBe(i);
    });
    expect(qualityCap(MAX_LEVEL)).toBe(EQUIP_MAX_QUALITY);
    expect(qualityCap(0)).toBe(1);
    let prev = 0;
    for (let lv = 1; lv <= MAX_LEVEL; lv++) {
      expect(qualityCap(lv)).toBeGreaterThanOrEqual(prev);
      prev = qualityCap(lv);
    }
  });

  it("満点でも、生産レベルが低ければ上限で止まる（capped）", () => {
    const perfect = [100, 100, 100, 100];
    expect(craftQuality(perfect, 1)).toEqual({ quality: 1, raw: 5, capped: true });
    expect(craftQuality(perfect, CRAFT_QUALITY_CAP_LEVEL[2]!)).toEqual({ quality: 3, raw: 5, capped: true });
    expect(craftQuality(perfect, CRAFT_QUALITY_CAP_LEVEL[4]!)).toEqual({ quality: 5, raw: 5, capped: false });
  });

  it("成績が悪ければ、レベルが高くても上限までは出ない", () => {
    expect(craftQuality([10, 20, 0], MAX_LEVEL)).toEqual({ quality: 1, raw: 1, capped: false });
    expect(craftQuality([65, 65, 65], MAX_LEVEL).quality).toBe(3);
  });
});

describe("成績の確かめ", () => {
  it("回数が合い、どれも 0〜満点の整数なら正しい", () => {
    expect(validScores([100, 0, 50, 99], 4)).toBe(true);
    expect(validScores([100, 0, 50], 4)).toBe(false);
    expect(validScores([100, 0, 50, 1, 1], 4)).toBe(false);
    expect(validScores([], 3)).toBe(false);
  });

  it("範囲外・小数・数でないものは受け付けない", () => {
    expect(validScores([101, 0, 0], 3)).toBe(false);
    expect(validScores([-1, 0, 0], 3)).toBe(false);
    expect(validScores([50.5, 0, 0], 3)).toBe(false);
    expect(validScores([NaN, 0, 0], 3)).toBe(false);
    expect(validScores([Infinity, 0, 0], 3)).toBe(false);
    expect(validScores(["100", 0, 0], 3)).toBe(false);
    expect(validScores([null, 0, 0], 3)).toBe(false);
    expect(validScores("100,0,0", 3)).toBe(false);
    expect(validScores(undefined, 3)).toBe(false);
    expect(validScores({ length: 3 }, 3)).toBe(false);
  });
});

describe("かかる時間の下限", () => {
  it("満点を出すには、始まってから少なくとも、準備と目印の時刻のぶんが要る", () => {
    expect(earliestHitSec(CRAFT_SCORE_MAX)).toBeCloseTo(CRAFT_RING_TARGET_SEC - CRAFT_PERFECT_SEC);
    expect(earliestHitSec(0)).toBe(0);
    const t = minCraftSec([100, 100, 100]);
    const expected = CRAFT_READY_SEC + 3 * (CRAFT_RING_TARGET_SEC - CRAFT_PERFECT_SEC) + 2 * CRAFT_GAP_SEC - CRAFT_TIME_SLACK_SEC;
    expect(t).toBeCloseTo(expected);
    expect(t).toBeGreaterThan(3);
  });

  it("高い点ほど、遅くまで待たないと出ない（早い叩きでは満点は出ない）", () => {
    for (let s = 1; s < CRAFT_SCORE_MAX; s++) expect(earliestHitSec(s + 1)).toBeGreaterThan(earliestHitSec(s));
    // 最短の時刻で叩いたとき、点数はちょうどその点以上になる
    for (const s of [1, 25, 50, 75, 99, 100]) expect(ringScore(earliestHitSec(s) + 1e-6)).toBeGreaterThanOrEqual(s);
    // 点数から逆算した最短より早く叩くと、その点には届かない
    for (const s of [25, 50, 75, 100]) expect(ringScore(earliestHitSec(s) - 0.01)).toBeLessThan(s);
  });

  it("成績が低ければ、早く終えられる。回数が多いほど長い", () => {
    expect(minCraftSec([0, 0, 0])).toBeLessThan(minCraftSec([100, 100, 100]));
    expect(minCraftSec([100, 100, 100, 100])).toBeGreaterThan(minCraftSec([100, 100, 100]));
    expect(minCraftSec([0, 0, 0])).toBeGreaterThanOrEqual(0);
  });
});

describe("まとめて作る", () => {
  const copper = RECIPE_DEFS.copper_sword;
  it("素材は、作る数に比例して要る", () => {
    for (const n of [1, 2, CRAFT_MAX_BATCH]) {
      expect(craftMaterials(copper, n)).toEqual(copper.materials.map((m) => ({ item: m.item, count: m.count * n })));
    }
  });

  it("経験値は、数と品質が増えるほど増える", () => {
    expect(craftExp(copper, 1, 1)).toBe(copper.exp);
    expect(craftExp(copper, 3, 1)).toBe(copper.exp * 3);
    expect(craftExp(copper, 1, 5)).toBeGreaterThan(craftExp(copper, 1, 1));
    expect(craftExp(copper, 5, 3)).toBeGreaterThan(craftExp(copper, 4, 3));
  });
});
