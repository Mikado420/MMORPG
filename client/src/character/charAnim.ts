import { PLAYER_HEIGHT, PLAYER_WALK_SPEED, type JobId } from "@mmorpg/shared";
import { BODY, CHAR_ANIM } from "./charConfig";
import type { CharModel } from "./charModel";

/** 毎フレームの体の状態 */
export interface Motion {
  /** 地面の上を動く速さ（m/秒） */
  speed: number;
  dashing: boolean;
  /** 回避中か（なり始めた瞬間に転がる） */
  dodging: boolean;
  down: boolean;
}

/** 関節の角度（と腰・体の高さ）。毎フレーム一から決めて関節に入れる */
interface Pose {
  bodyX: number;
  bodyY: number;
  hipsY: number;
  torsoX: number;
  torsoY: number;
  shLx: number;
  shLz: number;
  shRx: number;
  shRz: number;
  elL: number;
  elR: number;
  legL: number;
  legR: number;
  knL: number;
  knR: number;
}
type PoseKey = keyof Pose;

/** 攻撃・スキルの動き */
type ActionKind = "slash" | "sweep" | "thrust" | "cast" | "fire" | "raise";

/** [時間の割合, 値] の並び。間はなめらかにつなぐ */
type Keys = [number, number][];

/** 動きごとの、関節の角度の変わり方 */
const ACTIONS: Record<ActionKind, Partial<Record<PoseKey, Keys>>> = {
  // 剣を振りかぶって、前へ振り下ろす
  slash: { shRx: [[0, -0.3], [0.3, -2.7], [0.6, -0.5], [1, -0.5]], elR: [[0, -0.4], [0.3, -0.6], [0.6, -0.1], [1, -0.1]], torsoY: [[0, 0], [0.3, 0.35], [0.6, -0.35], [1, -0.3]], torsoX: [[0, 0], [0.6, 0.18], [1, 0.12]] },
  // 腕を横に伸ばし、体をひねって払う
  sweep: { shRx: [[0, -1.4], [1, -1.4]], shRz: [[0, 0.9], [1, 0.4]], elR: [[0, 0], [1, 0]], torsoY: [[0, 0], [0.25, 1.0], [0.6, -1.5], [1, -1.4]] },
  // 引いてから、前へ突く（脚も前後に開く）
  thrust: { shRx: [[0, -0.5], [0.25, -0.4], [0.45, -1.55], [1, -1.5]], elR: [[0, -1.6], [0.25, -1.8], [0.45, 0], [1, 0]], torsoX: [[0, 0], [0.45, 0.3], [1, 0.25]], legL: [[0, 0], [0.45, -0.7], [1, -0.6]], legR: [[0, 0], [0.45, 0.5], [1, 0.45]], knR: [[0, 0], [0.45, 0.5], [1, 0.4]] },
  // 杖を前へ突き出す
  cast: { shRx: [[0, -0.3], [0.25, -0.2], [0.45, -1.6], [1, -1.5]], elR: [[0, -0.6], [0.45, 0], [1, 0]], torsoX: [[0, 0], [0.45, 0.12], [1, 0.1]] },
  // 両手を前へ（火球）
  fire: { shRx: [[0, -0.8], [0.3, -2.2], [0.55, -1.4], [1, -1.4]], shLx: [[0, -0.8], [0.3, -2.2], [0.55, -1.4], [1, -1.4]], elL: [[0, -0.5], [0.55, 0], [1, 0]], elR: [[0, -0.5], [0.55, 0], [1, 0]], torsoX: [[0, 0], [0.3, -0.15], [0.55, 0.2], [1, 0.15]] },
  // 両手を上へ（瞬間移動）
  raise: { shRx: [[0, -1], [0.4, -2.9], [1, -2.9]], shLx: [[0, -1], [0.4, -2.9], [1, -2.9]], shRz: [[0, 0.2], [1, 0.4]], shLz: [[0, -0.2], [1, -0.4]], elL: [[0, 0], [1, 0]], elR: [[0, 0], [1, 0]] },
};

/** 脚の振れ幅 swing（ラジアン）で、足を滑らせずに進める1周期（左右1歩ずつ）の距離 */
export function strideLength(swing: number): number {
  return 4 * BODY.hipY * Math.sin(swing);
}

/**
 * キャラの動き（立ち止まり・走る・ダッシュ・回避・攻撃・スキル・倒れる）。
 * 骨の仕組みは使わず、関節ごとに回転を決めるだけ（軽い計算）
 */
export class CharAnimator {
  /** 足の運びの位置（ラジアン。2π で左右1歩ずつ） */
  private phase = 0;
  private time = 0;
  private run = 0;
  private lean = 0;
  private downW = 0;
  private rollT = -1;
  private wasDodging = false;
  private action: { kind: ActionKind; t: number; dur: number } | null = null;
  private pose = {} as Pose;

  constructor(private m: CharModel) {}

  /** 通常攻撃の動き（剣士は振り下ろし、魔道士は杖を突き出す） */
  playAttack(job: JobId): void {
    this.start(job === "mage" || job === "hunter" || job === "cleric" ? "cast" : "slash", CHAR_ANIM.attackSec);
  }

  /** スキルの動き */
  playSkill(job: JobId, skill: 1 | 2): void {
    // 聖職者の演奏は、楽器を掲げる
    const kind: ActionKind =
      job === "cleric" ? "raise" : job === "mage" || job === "hunter" ? (skill === 1 ? "fire" : "raise") : skill === 1 ? "sweep" : "thrust";
    this.start(kind, CHAR_ANIM.skillSec);
  }

  private start(kind: ActionKind, dur: number): void {
    this.action = { kind, t: 0, dur };
  }

  update(dt: number, mo: Motion): void {
    const A = CHAR_ANIM;
    this.time += dt;
    const k = 1 - Math.exp(-A.blendSharpness * dt);
    const runTarget = mo.down ? 0 : Math.min(1, mo.speed / A.runBlendSpeed);
    this.run += (runTarget - this.run) * k;
    this.lean += ((mo.dashing && !mo.down ? 1 : 0) - this.lean) * k;
    this.downW += ((mo.down ? 1 : 0) - this.downW) * Math.min(1, dt * 6);
    if (mo.dodging && !this.wasDodging && !mo.down) this.rollT = 0;
    this.wasDodging = mo.dodging;

    // 足の運び：振れ幅から1周期の距離を出し、進んだ距離だけ回す（足が滑って見えないように）
    const maxSwing = mo.dashing ? A.legSwingDash : A.legSwing;
    const frac = Math.min(1, Math.max(A.minSwingFrac, mo.speed / PLAYER_WALK_SPEED));
    const swing = maxSwing * frac;
    if (mo.speed > 0.05 && !mo.down) this.phase = (this.phase + (2 * Math.PI * mo.speed * dt) / strideLength(swing)) % (Math.PI * 4);

    const p = this.pose;
    const w = this.run;
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const breath = Math.sin(this.time * Math.PI * 2 * A.breathRate) * (1 - w);
    // 立ち止まり（呼吸）と走りを、速さで混ぜる
    p.bodyX = A.dashLeanBody * this.lean;
    p.bodyY = 0;
    p.hipsY = BODY.hipY - PLAYER_HEIGHT / 2 + w * A.bob * (Math.abs(c) - 0.5) + breath * 0.01;
    p.torsoX = w * 0.08 + A.dashLeanTorso * this.lean + breath * A.breath;
    p.torsoY = w * 0.12 * s;
    p.legL = w * swing * s;
    p.legR = -w * swing * s;
    // 膝は、脚を前へ戻すとき（足が浮いているとき）に曲げる
    p.knL = w * (0.1 + A.kneeBend * Math.max(0, -c) * frac);
    p.knR = w * (0.1 + A.kneeBend * Math.max(0, c) * frac);
    const arm = A.armSwing * frac * w;
    p.shLx = -arm * s;
    p.shRx = arm * s;
    p.shLz = -0.08 - breath * 0.03;
    p.shRz = 0.08 + breath * 0.03;
    p.elL = A.elbowIdle + (A.elbowRun - A.elbowIdle) * w;
    p.elR = p.elL;

    this.applyRoll(dt, p);
    this.applyAction(dt, p);
    // 倒れる：あお向けに寝る
    if (this.downW > 0.001) {
      const d = this.downW;
      p.bodyX = p.bodyX * (1 - d) - (Math.PI / 2) * d;
      p.bodyY += (-PLAYER_HEIGHT / 2 + A.downLift) * d;
      for (const key of ["legL", "legR", "knL", "knR", "torsoX", "torsoY", "elL", "elR"] as const) p[key] *= 1 - d;
      p.shLz -= 0.6 * d;
      p.shRz += 0.6 * d;
    }
    this.apply(p);
  }

  /** 回避：前へ1回転する。体を丸める */
  private applyRoll(dt: number, p: Pose): void {
    if (this.rollT < 0) return;
    this.rollT += dt;
    const u = this.rollT / CHAR_ANIM.rollSec;
    if (u >= 1) {
      this.rollT = -1;
      return;
    }
    const e = u * u * (3 - 2 * u);
    const tuck = Math.sin(Math.PI * u);
    p.bodyX += Math.PI * 2 * e;
    p.bodyY -= 0.35 * tuck;
    p.torsoX += 0.6 * tuck;
    p.legL = p.legL * (1 - tuck) - 1.3 * tuck;
    p.legR = p.legR * (1 - tuck) - 1.3 * tuck;
    p.knL = p.knL * (1 - tuck) + CHAR_ANIM.rollTuck * tuck;
    p.knR = p.knR * (1 - tuck) + CHAR_ANIM.rollTuck * tuck;
    p.shLx = p.shLx * (1 - tuck) - 1.2 * tuck;
    p.shRx = p.shRx * (1 - tuck) - 1.2 * tuck;
  }

  /** 攻撃・スキル：決まった関節だけ、動きの角度へ寄せる（入りは速く、終わりはゆっくり戻す） */
  private applyAction(dt: number, p: Pose): void {
    const a = this.action;
    if (!a) return;
    a.t += dt;
    const u = a.t / a.dur;
    if (u >= 1) {
      this.action = null;
      return;
    }
    const weight = u < 0.08 ? u / 0.08 : u > 0.7 ? (1 - u) / 0.3 : 1;
    const keys = ACTIONS[a.kind];
    for (const key in keys) {
      const k = key as PoseKey;
      p[k] += (sample(keys[k]!, u) - p[k]) * weight;
    }
  }

  private apply(p: Pose): void {
    const j = this.m.j;
    j.body.rotation.x = p.bodyX;
    j.body.position.y = p.bodyY;
    j.hips.position.y = p.hipsY;
    j.torso.rotation.set(p.torsoX, p.torsoY, 0);
    j.shoulderL.rotation.set(p.shLx, 0, p.shLz);
    j.shoulderR.rotation.set(p.shRx, 0, p.shRz);
    j.elbowL.rotation.x = p.elL;
    j.elbowR.rotation.x = p.elR;
    j.legL.rotation.x = p.legL;
    j.legR.rotation.x = p.legR;
    j.kneeL.rotation.x = p.knL;
    j.kneeR.rotation.x = p.knR;
  }
}

/** 時間の割合 u での値（区間の中はなめらかにつなぐ） */
function sample(keys: Keys, u: number): number {
  let prev = keys[0]!;
  for (const cur of keys) {
    if (u <= cur[0]) {
      if (cur === prev) return cur[1];
      const t = (u - prev[0]) / (cur[0] - prev[0]);
      return prev[1] + (cur[1] - prev[1]) * t * t * (3 - 2 * t);
    }
    prev = cur;
  }
  return prev[1];
}
