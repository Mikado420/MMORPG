import { describe, expect, it } from "vitest";
import {
  FLANK_GAP,
  LEAP_DISTANCE,
  LEAP_MP_COST,
  FLANK_MP_COST,
  createMoveState,
  flankDestination,
  leap,
  tryStartJobSkill,
  type CombatTarget,
} from "./index.js";

const open = () => true;
const enemy = (x: number, z: number): CombatTarget => ({ x, z, radius: 0.5 });

describe("剣闘士の跳躍斬り", () => {
  it("向いている方へ決まった距離だけ跳び、MP と待ち時間を使う", () => {
    const s = createMoveState(0, 0, 50);
    s.facing = 0;
    expect(tryStartJobSkill("gladiator", s, 2, [], open)).toBe(true);
    expect(s.z).toBeCloseTo(LEAP_DISTANCE);
    expect(s.x).toBeCloseTo(0);
    expect(s.mp).toBe(50 - LEAP_MP_COST);
    expect(tryStartJobSkill("gladiator", s, 2, [], open)).toBe(false);
  });

  it("壁・崖の手前で止まり、中には入らない", () => {
    const s = createMoveState(0, 0, 50);
    s.facing = 0;
    const walkable = (_x: number, z: number) => z < 2.2;
    expect(leap(s, walkable)).toBeLessThan(2.2);
    expect(walkable(s.x, s.z)).toBe(true);
  });
});

describe("盗賊の回り込み", () => {
  it("敵の背後（こちらから見て奥）へ移り、敵の方を向く", () => {
    const s = createMoveState(0, 0, 50);
    const e = enemy(0, 4);
    expect(tryStartJobSkill("thief", s, 2, [e], open)).toBe(true);
    expect(s.z).toBeCloseTo(4 + e.radius + FLANK_GAP);
    expect(Math.cos(s.facing)).toBeLessThan(-0.99);
    expect(s.mp).toBe(50 - FLANK_MP_COST);
  });

  it("敵が遠い・背後が壁や崖のときは使えず、MP も減らない", () => {
    const s = createMoveState(0, 0, 50);
    expect(tryStartJobSkill("thief", s, 2, [enemy(0, 30)], open)).toBe(false);
    const wall = (_x: number, z: number) => z < 4.5;
    expect(tryStartJobSkill("thief", s, 2, [enemy(0, 4)], wall)).toBe(false);
    expect(s.mp).toBe(50);
    expect(s.thrustCooldownLeft).toBe(0);
  });

  it("途中に壁があれば越えない", () => {
    const s = createMoveState(0, 0, 50);
    const gap = (_x: number, z: number) => !(z > 2 && z < 2.6);
    expect(flankDestination(s, [enemy(0, 4)], gap)).toBeNull();
  });
});
