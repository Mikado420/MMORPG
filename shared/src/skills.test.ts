import { describe, expect, it } from "vitest";
import {
  SIM_DT,
  SLASH_COOLDOWN,
  SLASH_MP_COST,
  SWORDSMAN_MAX_MP,
  THRUST_DISTANCE,
  THRUST_MP_COST,
  THRUST_STOP_GAP,
  createMoveState,
  stepMovement,
  tryStartSkill,
} from "./index.js";

const idle = { mx: 0, mz: 0, dodge: false };

describe("スキル", () => {
  it("使うと MP を使い、待ち時間が終わるまで使えない", () => {
    const s = createMoveState();
    expect(tryStartSkill(s, 1, [])).toBe(true);
    expect(s.mp).toBe(SWORDSMAN_MAX_MP - SLASH_MP_COST);
    expect(tryStartSkill(s, 1, [])).toBe(false);
    expect(tryStartSkill(s, 2, [])).toBe(true);
    for (let i = 0; i < Math.ceil(SLASH_COOLDOWN / SIM_DT) + 1; i++) stepMovement(s, idle, SIM_DT);
    expect(tryStartSkill(s, 1, [])).toBe(true);
  });

  it("MP が足りないと使えない", () => {
    const s = createMoveState();
    s.mp = THRUST_MP_COST - 0.1;
    expect(tryStartSkill(s, 2, [])).toBe(false);
    expect(s.mp).toBe(THRUST_MP_COST - 0.1);
  });

  it("踏み込み斬りは決まった距離を進み、敵の手前で止まる", () => {
    const s = createMoveState(0, 0);
    tryStartSkill(s, 2, []);
    expect(s.z).toBeCloseTo(THRUST_DISTANCE);
    const t = createMoveState(0, 0);
    tryStartSkill(t, 2, [{ x: 0, z: 3, radius: 0.5 }]);
    expect(3 - 0.5 - t.z).toBeLessThanOrEqual(THRUST_STOP_GAP);
    expect(t.z).toBeLessThan(THRUST_DISTANCE);
  });

  it("踏み込み斬りは入れない場所には進まない", () => {
    const s = createMoveState(0, 0);
    tryStartSkill(s, 2, [], (_x, z) => z < 1);
    expect(s.z).toBeLessThan(1);
  });
});
