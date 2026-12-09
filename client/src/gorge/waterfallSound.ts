import { colToWorld, gorgeWeight, rowToWorld } from "@mmorpg/shared";
import { audio } from "../audio/audio";
import { WATERFALL_SOUND as W } from "./gorgeConfig";
import { WATERFALL as WF } from "../landmarks/landmarkConfig";

/**
 * 大滝の音：白い雑音を、ローパスで低く丸めて流し続ける。大滝に近いほど大きく、高い音まで混じる。
 * 音のしくみ（audio/）が使えるようになったら始まる。音量の設定もそこでかかる
 */
export class WaterfallSound {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private readonly x = colToWorld(WF.cell[0]);
  private readonly z = rowToWorld(WF.cell[1]);

  constructor() {
    audio.whenReady((ctx, out) => this.start(ctx, out));
  }

  private start(ctx: AudioContext, out: AudioNode): void {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // ブラウン雑音（低い音が強い、水の流れのような雑音）
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(out);
    src.start();
    this.ctx = ctx;
    this.filter = filter;
    this.gain = gain;
  }

  /** 毎フレーム呼ぶ（x, z はプレイヤーの位置、height はその場所の地面の高さ） */
  update(x: number, z: number, height: number): void {
    if (!this.ctx || !this.gain || !this.filter) return;
    const d = Math.hypot(x - this.x, z - this.z);
    const k = Math.min(1, Math.max(0, (W.farM - d) / (W.farM - W.nearM)));
    const near = k * k;
    const level = W.maxGain * near + W.gorgeBonus * gorgeWeight(x, z, height);
    const t = this.ctx.currentTime;
    this.gain.gain.setTargetAtTime(level, t, 0.4);
    this.filter.frequency.setTargetAtTime(W.freqFar + (W.freqNear - W.freqFar) * near, t, 0.4);
  }
}
