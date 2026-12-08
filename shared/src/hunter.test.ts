import { describe, expect, it } from "vitest";
import { ARROW_COOLDOWN, BACKSTEP_DISTANCE, BACKSTEP_MP_COST, SHOT_DEFS, backstep, createMoveState, tryStartJobAttack, tryStartJobSkill, type CombatTarget } from "./index.js";

const open = () => true;
const enemy = (x: number, z: number): CombatTarget => ({ x, z, radius: 0.5 });

describe("狩人", () => {
  it("矢は MP を使わず、射程の中の遠い敵へ向く", () => {
    const s = createMoveState(0, 0, 50);
    s.facing = 0;
    s.autoAim = true;
    expect(tryStartJobAttack("hunter", s, [enemy(25, 0)])).toBe(true);
    expect(s.facing).toBeCloseTo(Math.PI / 2);
    expect(s.mp).toBe(50);
    expect(s.attackCooldownLeft).toBe(ARROW_COOLDOWN);
    expect(SHOT_DEFS.arrow.magic).toBe(false);
  });

  it("後方跳びは向きと反対へ跳び、MP を使う", () => {
    const s = createMoveState(0, 0, 50);
    s.facing = 0;
    s.autoAim = true;
    expect(tryStartJobSkill("hunter", s, 2, [enemy(0, 5)], open)).toBe(true);
    expect(s.z).toBeCloseTo(-BACKSTEP_DISTANCE);
    expect(s.facing).toBeCloseTo(0);
    expect(s.mp).toBe(50 - BACKSTEP_MP_COST);
  });

  it("後方跳びは崖・壁の中に入らない", () => {
    const s = createMoveState(0, 0, 50);
    s.facing = 0;
    const walkable = (_x: number, z: number) => z > -2.2;
    expect(backstep(s, walkable)).toBeLessThan(2.2);
    expect(walkable(s.x, s.z)).toBe(true);
  });
});
