import { describe, expect, it } from "vitest";
import {
  DODGE_COOLDOWN,
  DODGE_DISTANCE,
  DODGE_DURATION,
  PLAYER_WALK_SPEED,
  SIM_DT,
  WORLD_HALF_SIZE,
  createMoveState,
  sanitizeMoveInput,
  stepMovement,
} from "./index.js";

const idle = { mx: 0, mz: 0, dodge: false };

describe("stepMovement", () => {
  it("1秒歩くと歩く速さぶん進み、進む向きを向く", () => {
    const s = createMoveState();
    for (let i = 0; i < 30; i++) stepMovement(s, { mx: 1, mz: 0, dodge: false }, 1 / 30);
    expect(s.x).toBeCloseTo(PLAYER_WALK_SPEED);
    expect(s.z).toBeCloseTo(0);
    expect(s.facing).toBeCloseTo(Math.PI / 2);
  });

  it("回避はちょうど回避の距離だけ進む", () => {
    const s = createMoveState();
    stepMovement(s, { mx: 0, mz: 0, dodge: true }, SIM_DT);
    for (let i = 0; i < 20; i++) stepMovement(s, idle, SIM_DT);
    expect(s.z).toBeCloseTo(DODGE_DISTANCE);
    expect(s.x).toBeCloseTo(0);
  });

  it("回避の後、待ち時間が過ぎるまで次の回避はできない", () => {
    const s = createMoveState();
    stepMovement(s, { ...idle, dodge: true }, SIM_DT);
    const steps = Math.floor((DODGE_DURATION + DODGE_COOLDOWN) / SIM_DT) - 2;
    for (let i = 0; i < steps; i++) stepMovement(s, idle, SIM_DT);
    stepMovement(s, { ...idle, dodge: true }, SIM_DT);
    expect(s.dodgeTimeLeft).toBe(0);
    for (let i = 0; i < 5; i++) stepMovement(s, idle, SIM_DT);
    stepMovement(s, { ...idle, dodge: true }, SIM_DT);
    expect(s.dodgeTimeLeft).toBeGreaterThan(0);
  });

  it("世界の端より外には出ない", () => {
    const s = createMoveState(WORLD_HALF_SIZE - 0.1, 0);
    for (let i = 0; i < 30; i++) stepMovement(s, { mx: 1, mz: 0, dodge: false }, SIM_DT);
    expect(s.x).toBe(WORLD_HALF_SIZE);
  });
});

describe("sanitizeMoveInput", () => {
  it("長すぎる方向は長さ1に縮める", () => {
    const r = sanitizeMoveInput({ mx: 30, mz: 40, dodge: false });
    expect(r).not.toBeNull();
    expect(Math.hypot(r!.mx, r!.mz)).toBeCloseTo(1);
  });

  it("おかしな値は受け付けない", () => {
    expect(sanitizeMoveInput(null)).toBeNull();
    expect(sanitizeMoveInput({ mx: Number.NaN, mz: 0, dodge: false })).toBeNull();
    expect(sanitizeMoveInput({ mx: "1", mz: 0, dodge: false })).toBeNull();
    expect(sanitizeMoveInput({ mx: 0, mz: 0 })).toBeNull();
  });
});
