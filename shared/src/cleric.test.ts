import { describe, expect, it } from "vitest";
import { CLERIC_PLAY_SEC, CLERIC_SUPPORT_RANGE, HEAL_COOLDOWN, HEAL_MP_COST, MARCH_MP_COST } from "./clericConstants.js";
import { healAmount, inSupportRange, tryStartClericSkill } from "./cleric.js";
import { createMoveState } from "./movement.js";

describe("聖職者の計算", () => {
  it("演奏は MP を使い、待ち時間を決め、演奏の時間が始まる。MP が足りないと使えない", () => {
    const s = createMoveState(0, 0, HEAL_MP_COST);
    expect(tryStartClericSkill(s, 1)).toBe(true);
    expect(s.mp).toBe(0);
    expect(s.slashCooldownLeft).toBe(HEAL_COOLDOWN);
    expect(s.playLeft).toBe(CLERIC_PLAY_SEC);
    expect(tryStartClericSkill(s, 2)).toBe(MARCH_MP_COST <= 0);
  });

  it("届く距離は10mちょうどまで", () => {
    expect(CLERIC_SUPPORT_RANGE).toBe(10);
    expect(inSupportRange(0, 0, 6, 8)).toBe(true);
    expect(inSupportRange(0, 0, 6, 8.01)).toBe(false);
  });

  it("回復量は最大 HP と攻撃力で増え、少なくとも1", () => {
    expect(healAmount(200, 10)).toBeGreaterThan(healAmount(100, 10));
    expect(healAmount(100, 20)).toBeGreaterThan(healAmount(100, 10));
    expect(healAmount(0, 0)).toBe(1);
  });
});
