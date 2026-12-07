import { describe, expect, it } from "vitest";
import {
  DODGE_COOLDOWN,
  DODGE_DISTANCE,
  DODGE_DURATION,
  DASH_START_TIME,
  PLAYER_DASH_SPEED,
  PLAYER_WALK_SPEED,
  SIM_DT,
  WORLD_HALF_SIZE,
  copyMoveState,
  createMoveState,
  isDashing,
  tryStartAttack,
  sanitizeMoveInput,
  stepMovement,
} from "./index.js";

const idle = { mx: 0, mz: 0, dodge: false };

const east = { mx: 1, mz: 0, dodge: false };

function walk(s: ReturnType<typeof createMoveState>, seconds: number, input = east): void {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) stepMovement(s, input, SIM_DT);
}

describe("自動ダッシュ", () => {
  it("同じ方向へ動き続けると、DASH_START_TIME のあとダッシュの速さになる", () => {
    const s = createMoveState();
    walk(s, DASH_START_TIME - 0.2);
    expect(isDashing(s)).toBe(false);
    expect(s.speed).toBeCloseTo(PLAYER_WALK_SPEED);
    walk(s, 1.2);
    expect(isDashing(s)).toBe(true);
    expect(s.speed).toBeCloseTo(PLAYER_DASH_SPEED);
  });

  it("止まる・向きを変える・攻撃で解除される", () => {
    const s = createMoveState();
    walk(s, 2);
    expect(isDashing(s)).toBe(true);
    stepMovement(s, idle, SIM_DT);
    expect(isDashing(s)).toBe(false);
    walk(s, 2);
    walk(s, 0.1, { mx: 0, mz: 1, dodge: false });
    expect(isDashing(s)).toBe(false);
    walk(s, 2, { mx: 0, mz: 1, dodge: false });
    expect(isDashing(s)).toBe(true);
    expect(tryStartAttack(s, [])).toBe(true);
    expect(isDashing(s)).toBe(false);
  });

  it("スティックを半分倒すと半分の速さで、ダッシュにならない", () => {
    const s = createMoveState();
    walk(s, 3, { mx: 0.5, mz: 0, dodge: false });
    expect(s.speed).toBeCloseTo(PLAYER_WALK_SPEED / 2);
    expect(isDashing(s)).toBe(false);
  });

  it("止まると、少しすべってから止まる（減速）", () => {
    const s = createMoveState();
    walk(s, 1);
    const x = s.x;
    stepMovement(s, idle, SIM_DT);
    expect(s.x).toBeGreaterThan(x);
    walk(s, 0.5, idle);
    expect(s.speed).toBe(0);
  });

  it("server と client が同じ入力から同じ状態になる（コピーしても同じ）", () => {
    const a = createMoveState();
    const b = createMoveState();
    walk(a, 2);
    copyMoveState(a, b);
    walk(a, 0.5);
    walk(b, 0.5);
    expect(b.x).toBe(a.x);
    expect(b.speed).toBe(a.speed);
    expect(b.dashTime).toBe(a.dashTime);
  });
});

describe("stepMovement", () => {
  it("1秒歩くと、動き出しの加速ぶんだけ少なく歩く速さぶん進み、進む向きを向く", () => {
    const s = createMoveState();
    for (let i = 0; i < 30; i++) stepMovement(s, { mx: 1, mz: 0, dodge: false }, 1 / 30);
    expect(s.x).toBeLessThan(PLAYER_WALK_SPEED);
    expect(s.x).toBeGreaterThan(PLAYER_WALK_SPEED * 0.9);
    expect(s.speed).toBeCloseTo(PLAYER_WALK_SPEED);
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
