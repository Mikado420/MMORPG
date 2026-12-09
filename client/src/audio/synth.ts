/** 音を作る道具。1つの音（voice）の中で、音の波と雑音を時間をずらして重ねる（時刻は音の始まりからの秒） */
export type ToneOpts = {
  /** 終わりの高さ（Hz）。指定すると、始めからなめらかに変わる */
  to?: number;
  /** 音量が最大になるまでの秒数 */
  attack?: number;
};
export type NoiseOpts = ToneOpts & {
  filter?: BiquadFilterType;
  /** フィルターの周波数（Hz）。to で終わりの周波数 */
  freq?: number;
  q?: number;
};

export class Synth {
  /** 作った音が鳴り終わる時刻（始まりからの秒） */
  end = 0;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
    private t0: number,
    private pitch: number,
    private noiseBuf: AudioBuffer,
  ) {}

  private env(at: number, dur: number, vol: number, attack: number): GainNode {
    const g = this.ctx.createGain();
    const t = this.t0 + at;
    const a = Math.min(attack, dur * 0.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    this.end = Math.max(this.end, at + dur + 0.03);
    return g;
  }

  tone(type: OscillatorType, freq: number, at: number, dur: number, vol: number, o: ToneOpts = {}): void {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    const t = this.t0 + at;
    osc.frequency.setValueAtTime(freq * this.pitch, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to * this.pitch), t + dur);
    osc.connect(this.env(at, dur, vol, o.attack ?? 0.008));
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  noise(at: number, dur: number, vol: number, o: NoiseOpts = {}): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = o.filter ?? "bandpass";
    const t = this.t0 + at;
    const freq = (o.freq ?? 1000) * this.pitch;
    f.frequency.setValueAtTime(freq, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.to * this.pitch), t + dur);
    f.Q.value = o.q ?? 1;
    src.connect(f).connect(this.env(at, dur, vol, o.attack ?? 0.01));
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }
}
