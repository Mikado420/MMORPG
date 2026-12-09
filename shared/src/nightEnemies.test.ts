import { describe, expect, it } from "vitest";
import { ENEMY_DEFS } from "./enemyDefs.js";
import { NIGHT_CAMPS, NIGHT_ENEMY_DEFS, isLightAttack, isStealable } from "./nightEnemies.js";
import { SHOT_DEFS } from "./mage.js";
import { POIS } from "./poi.js";

describe("夜の敵", () => {
  it("4種とも夜だけ出る敵で、出現場所の群れがある", () => {
    for (const kind of Object.keys(NIGHT_ENEMY_DEFS) as Array<keyof typeof NIGHT_ENEMY_DEFS>) {
      expect(ENEMY_DEFS[kind].nightOnly, kind).toBe(true);
      expect(NIGHT_CAMPS.some((c) => c.kind === kind), kind).toBe(true);
    }
  });

  it("盗めるのは素材だけ（ポーション・アンチドートは盗まない）", () => {
    expect(isStealable("herb")).toBe(true);
    expect(isStealable("fairy_dust")).toBe(true);
    expect(isStealable("potion")).toBe(false);
    expect(isStealable("antidote")).toBe(false);
  });

  it("聖職者の音撃は光属性。光属性だけが骸骨兵の起き上がりを防ぐ", () => {
    expect(SHOT_DEFS.sonic.element).toBe("light");
    expect(isLightAttack(SHOT_DEFS.sonic.element)).toBe(true);
    expect(isLightAttack(SHOT_DEFS.fireball.element)).toBe(false);
    expect(isLightAttack("none")).toBe(false);
  });

  it("古い墓所の見どころが、骸骨兵の出る場所にある", () => {
    const grave = POIS.find((p) => p.look === "grave")!;
    const sk = NIGHT_CAMPS.filter((c) => c.kind === "skeleton_soldier");
    for (const c of sk) expect(Math.hypot(c.x - grave.x, c.z - grave.z)).toBeLessThan(40);
  });
});
