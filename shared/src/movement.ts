// 移動の計算（client と server で同じ式を使う）

import {
  DASH_ACCEL,
  DASH_MIN_TILT,
  DASH_SAME_DIR_DOT,
  DASH_START_TIME,
  DODGE_COOLDOWN,
  DODGE_DISTANCE,
  DODGE_DURATION,
  MOVE_RAMP_TIME,
  PLAYER_DASH_SPEED,
  PLAYER_WALK_SPEED,
  SLOW_SPEED_MULT,
  SWORDSMAN_MAX_MP,
  WORLD_HALF_SIZE,
} from "./constants.js";
import { CLERIC_PLAY_SPEED_MULT } from "./clericConstants.js";
import { SKILL_SLOT_COUNT } from "./skillConstants.js";
import { CHARGE_MAX_STAGE } from "./treeSkillConstants.js";
import { sanitizeCharge } from "./treeSkills.js";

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
  /** 次の通常攻撃ができるまでの残り時間（秒）。攻撃は combat.ts の tryStartAttack で始める */
  attackCooldownLeft: number;
  /** MP（スキルで減る。回復は stepMovement で行う） */
  mp: number;
  /**
   * スキル1・2 の、次に使えるまでの残り時間（秒）。名前は剣士のスキルのままだが、職業を問わず使う
   * （剣士は斬り払い・踏み込み斬り、魔道士は火球・瞬間移動）。始めるのは shared/jobSkills.ts の tryStartJobSkill
   */
  slashCooldownLeft: number;
  thrustCooldownLeft: number;
  /** いまの速さ（m/秒）。動き出し・止まりでなめらかに変わる */
  speed: number;
  /** 同じ方向へ動き続けている時間（秒）。DASH_START_TIME を過ぎると自動ダッシュ。戦い・被弾・止まりで 0 に戻る */
  dashTime: number;
  /** 攻撃の自動追従が入か（切のとき、向きの補正は前方だけ）。持ち物の「設定」で選ぶ */
  autoAim: boolean;
  /** 動きが遅くなっている残り時間（秒。ミストフェアリーの冷たい霧）。0 なら遅くなっていない。遅いあいだ、歩く・ダッシュの速さは SLOW_SPEED_MULT 倍 */
  slowLeft: number;
  /** 蔦に拘束されている残り時間（秒。大樹の守護神）。0 なら動ける。拘束中は歩く・回避・攻撃・スキルができない。減らすのは server */
  holdLeft: number;
  /** 聖職者の演奏の残り時間（秒）。0 なら演奏していない。演奏中、歩く・ダッシュの速さは CLERIC_PLAY_SPEED_MULT 倍 */
  playLeft: number;
}

/** 移動の計算1回ぶんの入力 */
export interface MoveInput {
  mx: number;
  mz: number;
  dodge: boolean;
  /** この回に通常攻撃をしたいか（押している間は true のまま） */
  attack?: boolean;
  /** この回に使いたいスキルの枠の番号（1〜SKILL_SLOT_COUNT。なければ 0 か書かない） */
  skill?: number;
  /** 溜めて使うスキルの、溜めた段階（0〜CHARGE_MAX_STAGE。なければ 0） */
  charge?: number;
  /** 攻撃の自動追従を使うか（書いていなければ使う） */
  aim?: boolean;
}

/** mp は最初の MP（職業の最大値を渡す。なければ剣士の最大値） */
export function createMoveState(x = 0, z = 0, mp = SWORDSMAN_MAX_MP): MoveState {
  return {
    x,
    z,
    facing: 0,
    dodgeTimeLeft: 0,
    dodgeCooldownLeft: 0,
    dodgeDirX: 0,
    dodgeDirZ: 1,
    attackCooldownLeft: 0,
    mp,
    slashCooldownLeft: 0,
    thrustCooldownLeft: 0,
    speed: 0,
    dashTime: 0,
    autoAim: true,
    slowLeft: 0,
    holdLeft: 0,
    playLeft: 0,
  };
}

/** 自動ダッシュ中か */
export function isDashing(state: Pick<MoveState, "dashTime">): boolean {
  return state.dashTime >= DASH_START_TIME;
}

/** 自動ダッシュを解除する（攻撃・スキル・被弾のとき。速さはそのまま、なめらかに歩きへ戻る） */
export function cancelDash(state: Pick<MoveState, "dashTime">): void {
  state.dashTime = 0;
}

export function copyMoveState(
  from: Omit<MoveState, "autoAim" | "slowLeft" | "holdLeft" | "playLeft"> & {
    autoAim?: boolean;
    slowLeft?: number;
    holdLeft?: number;
    playLeft?: number;
  },
  to: MoveState,
): void {
  to.x = from.x;
  to.z = from.z;
  to.facing = from.facing;
  to.dodgeTimeLeft = from.dodgeTimeLeft;
  to.dodgeCooldownLeft = from.dodgeCooldownLeft;
  to.dodgeDirX = from.dodgeDirX;
  to.dodgeDirZ = from.dodgeDirZ;
  to.attackCooldownLeft = from.attackCooldownLeft;
  to.mp = from.mp;
  to.slashCooldownLeft = from.slashCooldownLeft;
  to.thrustCooldownLeft = from.thrustCooldownLeft;
  to.speed = from.speed;
  to.dashTime = from.dashTime;
  if (from.autoAim !== undefined) to.autoAim = from.autoAim;
  to.slowLeft = from.slowLeft ?? 0;
  to.holdLeft = from.holdLeft ?? 0;
  to.playLeft = from.playLeft ?? 0;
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
  // 攻撃は true のときだけ受け付ける（書いていなければ攻撃しない）
  const attack = r.attack === true;
  // スキルは枠の番号（1〜SKILL_SLOT_COUNT）だけ受け付ける
  const skill = typeof r.skill === "number" && Number.isInteger(r.skill) && r.skill >= 1 && r.skill <= SKILL_SLOT_COUNT ? r.skill : 0;
  const aim = r.aim !== false;
  const charge = sanitizeCharge(r.charge, CHARGE_MAX_STAGE);
  const len = Math.hypot(mx, mz);
  if (len > 1) return { mx: mx / len, mz: mz / len, dodge, attack, skill, charge, aim };
  return { mx, mz, dodge, attack, skill, charge, aim };
}

/** その場所に立てるか（海・湖・急な斜面などは false）。shared/src/walkable.ts の isWalkable を使う */
/** fromX・fromZ は、動く前の場所（あれば。段差の上り下りの判定に使う） */
export type WalkableFn = (x: number, z: number, fromX?: number, fromZ?: number) => boolean;

/**
 * 移動の計算を dt 秒ぶん進める（state を書き換える）。
 * walkable があれば、入れない場所には進まない（壁にそって滑る）。client の予測と server で同じものを渡す
 */
export function stepMovement(state: MoveState, input: MoveInput, dt: number, walkable?: WalkableFn): void {
  state.dodgeCooldownLeft = Math.max(0, state.dodgeCooldownLeft - dt);
  state.attackCooldownLeft = Math.max(0, state.attackCooldownLeft - dt);
  state.slashCooldownLeft = Math.max(0, state.slashCooldownLeft - dt);
  state.thrustCooldownLeft = Math.max(0, state.thrustCooldownLeft - dt);
  state.slowLeft = Math.max(0, state.slowLeft - dt);
  state.playLeft = Math.max(0, state.playLeft - dt);
  // 蔦に拘束されているあいだは、その場から動けない（回避もできない）。残り時間は server が減らす（client は届いた値を使う）
  if (state.holdLeft > 0) {
    state.speed = 0;
    state.dashTime = 0;
    return;
  }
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
    state.speed = 0;
    state.dashTime = 0;
    state.dodgeCooldownLeft = DODGE_DURATION + DODGE_COOLDOWN;
  }

  if (state.dodgeTimeLeft > 0) {
    // 回避の残り時間ぶんだけ、回避の速さで進む
    const t = Math.min(dt, state.dodgeTimeLeft);
    const speed = DODGE_DISTANCE / DODGE_DURATION;
    moveBy(state, state.dodgeDirX * speed * t, state.dodgeDirZ * speed * t, walkable);
    state.dodgeTimeLeft = Math.max(0, state.dodgeTimeLeft - dt);
    state.facing = Math.atan2(state.dodgeDirX, state.dodgeDirZ);
  } else {
    stepWalk(state, input, dt, walkable);
  }
}

/** 歩き・ダッシュ。倒した量で速さが変わり、動き出しと止まりは速さがなめらかに変わる */
function stepWalk(state: MoveState, input: MoveInput, dt: number, walkable?: WalkableFn): void {
  const len = Math.hypot(input.mx, input.mz);
  const tilt = Math.min(1, len);
  let dirX = Math.sin(state.facing);
  let dirZ = Math.cos(state.facing);
  if (len > 1e-6) {
    const ix = input.mx / len;
    const iz = input.mz / len;
    // 前と同じ向きなら、ダッシュの時間をためる。向きが変わる・倒し足りないときは最初から
    if (tilt >= DASH_MIN_TILT && ix * dirX + iz * dirZ >= DASH_SAME_DIR_DOT) state.dashTime += dt;
    else state.dashTime = 0;
    dirX = ix;
    dirZ = iz;
    state.facing = Math.atan2(ix, iz);
  } else {
    state.dashTime = 0;
  }
  const dashing = isDashing(state);
  // 冷たい霧で動きが遅くなっているあいだは、歩きもダッシュも遅い（加速はふつうなので、今の速さが目標より速ければ速やかに落ちる）
  // 聖職者の演奏中も、ゆっくり動ける
  const slow = (state.slowLeft > 0 ? SLOW_SPEED_MULT : 1) * (state.playLeft > 0 ? CLERIC_PLAY_SPEED_MULT : 1);
  const target = (dashing ? PLAYER_DASH_SPEED : PLAYER_WALK_SPEED * tilt) * slow;
  const ramp = PLAYER_WALK_SPEED / MOVE_RAMP_TIME;
  const rate = target > state.speed && dashing ? DASH_ACCEL : ramp;
  if (target > state.speed) state.speed = Math.min(target, state.speed + rate * dt);
  else state.speed = Math.max(target, state.speed - ramp * dt);
  if (state.speed > 0) moveBy(state, dirX * state.speed * dt, dirZ * state.speed * dt, walkable);
}

/**
 * dx, dz だけ進む。入れない場所なら、片方の軸だけ進む（壁にそって滑る）。それも無理ならその場に止まる。
 * いま立っている場所が入れない場所なら（本来ありえない）、抜け出せるよう制限しない
 */
function moveBy(state: MoveState, dx: number, dz: number, walkable?: WalkableFn): void {
  const nx = clamp(state.x + dx, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
  const nz = clamp(state.z + dz, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
  if (!walkable || !walkable(state.x, state.z) || walkable(nx, nz, state.x, state.z)) {
    state.x = nx;
    state.z = nz;
    return;
  }
  // 動きが大きい軸から試す
  const xFirst = Math.abs(dx) >= Math.abs(dz);
  const tries: Array<[number, number]> = xFirst ? [[nx, state.z], [state.x, nz]] : [[state.x, nz], [nx, state.z]];
  for (const [tx, tz] of tries) {
    if ((tx !== state.x || tz !== state.z) && walkable(tx, tz, state.x, state.z)) {
      state.x = tx;
      state.z = tz;
      return;
    }
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
