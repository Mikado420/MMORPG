// 移動の計算（client と server で同じ式を使う）

import {
  DODGE_COOLDOWN,
  DODGE_DISTANCE,
  DODGE_DURATION,
  PLAYER_WALK_SPEED,
  WORLD_HALF_SIZE,
} from "./constants.js";

/** 地面の上の向き（x：東、z：北。y は使わない） */
export interface Vec2 {
  x: number;
  z: number;
}

/**
 * 入力とカメラの向きから、移動方向（長さ0か1）を求める。
 * forward / right は -1〜1（前・右が正）。
 * cameraAlpha は Babylon の ArcRotateCamera の alpha。
 * カメラが見ている向きは (-cos α, -sin α)。
 */
export function moveDirection(forward: number, right: number, cameraAlpha: number): Vec2 {
  const fx = -Math.cos(cameraAlpha);
  const fz = -Math.sin(cameraAlpha);
  // 左手系なので、右向きは (fz, -fx)
  const x = fx * forward + fz * right;
  const z = fz * forward - fx * right;
  const len = Math.hypot(x, z);
  if (len < 1e-6) return { x: 0, z: 0 };
  return { x: x / len, z: z / len };
}

/** 移動の計算に必要な状態（server が持つ正しい値と、client の予測の両方で使う） */
export interface MoveState {
  x: number;
  z: number;
  /** 向き（ラジアン。0 で +z、π/2 で +x） */
  facing: number;
  dodgeTimeLeft: number;
  dodgeCooldownLeft: number;
  dodgeDirX: number;
  dodgeDirZ: number;
}

/** 移動の計算1回ぶんの入力 */
export interface MoveInput {
  mx: number;
  mz: number;
  dodge: boolean;
}

export function createMoveState(x = 0, z = 0): MoveState {
  return { x, z, facing: 0, dodgeTimeLeft: 0, dodgeCooldownLeft: 0, dodgeDirX: 0, dodgeDirZ: 1 };
}

export function copyMoveState(from: MoveState, to: MoveState): void {
  to.x = from.x;
  to.z = from.z;
  to.facing = from.facing;
  to.dodgeTimeLeft = from.dodgeTimeLeft;
  to.dodgeCooldownLeft = from.dodgeCooldownLeft;
  to.dodgeDirX = from.dodgeDirX;
  to.dodgeDirZ = from.dodgeDirZ;
}

/**
 * 送られてきた入力を安全な形に直す（server 用）。おかしな値なら null。
 * 方向の長さが1を超えていたら1に縮める。
 */
export function sanitizeMoveInput(raw: unknown): MoveInput | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const { mx, mz, dodge } = r;
  if (typeof mx !== "number" || typeof mz !== "number" || typeof dodge !== "boolean") return null;
  if (!Number.isFinite(mx) || !Number.isFinite(mz)) return null;
  const len = Math.hypot(mx, mz);
  if (len > 1) return { mx: mx / len, mz: mz / len, dodge };
  return { mx, mz, dodge };
}

/** 移動の計算を dt 秒ぶん進める（state を書き換える） */
export function stepMovement(state: MoveState, input: MoveInput, dt: number): void {
  state.dodgeCooldownLeft = Math.max(0, state.dodgeCooldownLeft - dt);
  const moving = input.mx !== 0 || input.mz !== 0;

  if (input.dodge && state.dodgeTimeLeft <= 0 && state.dodgeCooldownLeft <= 0) {
    // 入力中ならその向きへ。そうでなければ今向いている方向へ
    if (moving) {
      const len = Math.hypot(input.mx, input.mz);
      state.dodgeDirX = input.mx / len;
      state.dodgeDirZ = input.mz / len;
    } else {
      state.dodgeDirX = Math.sin(state.facing);
      state.dodgeDirZ = Math.cos(state.facing);
    }
    state.dodgeTimeLeft = DODGE_DURATION;
    state.dodgeCooldownLeft = DODGE_DURATION + DODGE_COOLDOWN;
  }

  if (state.dodgeTimeLeft > 0) {
    // 回避の残り時間ぶんだけ、回避の速さで進む
    const t = Math.min(dt, state.dodgeTimeLeft);
    const speed = DODGE_DISTANCE / DODGE_DURATION;
    state.x += state.dodgeDirX * speed * t;
    state.z += state.dodgeDirZ * speed * t;
    state.dodgeTimeLeft = Math.max(0, state.dodgeTimeLeft - dt);
    state.facing = Math.atan2(state.dodgeDirX, state.dodgeDirZ);
  } else {
    state.x += input.mx * PLAYER_WALK_SPEED * dt;
    state.z += input.mz * PLAYER_WALK_SPEED * dt;
    if (moving) state.facing = Math.atan2(input.mx, input.mz);
  }

  state.x = clamp(state.x, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
  state.z = clamp(state.z, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
