import { isBigHitFx } from "../settings";
import { HIT_FX, SKILL_FX } from "./fxConfig";

/** ヒットストップ：当たった一瞬、時間の進みをほぼ止める。実際の経過時間を渡すと、進める時間を返す */
export class HitStop {
  private left = 0;

  /** sec 秒だけ止める（いま止まっているなら、長いほうに合わせる） */
  trigger(sec: number): void {
    this.left = Math.max(this.left, sec);
  }

  /** 毎フレーム1回呼ぶ。止まっている間は 0 を返す */
  scale(realDt: number): number {
    if (this.left <= 0) return realDt;
    this.left = Math.max(0, this.left - realDt);
    return 0;
  }
}

/** 自分の攻撃が敵に当たったときの、画面の止まりと揺れ（heavy は強い攻撃、big は大技。大技の分は設定で切れる） */
export function applyMyHitFx(stop: HitStop, shake: CameraShake, heavy: boolean, big: boolean): void {
  const bigFx = big && isBigHitFx();
  stop.trigger(bigFx ? SKILL_FX.bigStopSec : heavy ? HIT_FX.stopHeavySec : HIT_FX.stopSec);
  if (bigFx) shake.add(SKILL_FX.bigShakeAmp, SKILL_FX.bigShakeSec);
  else shake.add(heavy ? HIT_FX.shakeHeavyAmp : HIT_FX.shakeAmp, heavy ? HIT_FX.shakeHeavySec : HIT_FX.shakeSec);
}

/** カメラの小さな揺れ。強い攻撃のとき */
export class CameraShake {
  private amp = 0;
  private total = 0;
  private left = 0;
  private time = 0;

  add(amp: number, sec: number): void {
    // 今より強い揺れのときだけ置き換える
    if (this.left > 0 && amp * sec < this.amp * this.left) return;
    this.amp = amp;
    this.total = sec;
    this.left = sec;
  }

  /** 毎フレーム呼ぶ。画面上のずれ（m）を out に入れる */
  update(dt: number, out: { x: number; y: number }): void {
    if (this.left <= 0) {
      out.x = 0;
      out.y = 0;
      return;
    }
    this.left = Math.max(0, this.left - dt);
    this.time += dt;
    const k = (this.left / this.total) ** 2 * this.amp;
    out.x = Math.sin(this.time * HIT_FX.shakeFreq) * k;
    out.y = Math.cos(this.time * HIT_FX.shakeFreq * 1.3) * k;
  }
}
