import { AUDIO_RULES, Throttle, VoiceLimiter, distanceGain, finalVolume } from "@mmorpg/shared";
import { onSoundSettings, soundSettings } from "../settings";
import { NO_JITTER, OTHERS_LEVEL, SOUND_GAP_MS, SOUND_LEVEL, type SoundId } from "./audioConfig";
import { SOUNDS } from "./sounds";
import { Synth } from "./synth";

export type PlayOpts = {
  /** 音が出た場所（なければ自分のところ。遠いと小さくなり、30m より遠いと鳴らさない） */
  at?: { x: number; z: number };
  /** 音量の倍率 */
  vol?: number;
  /** 音の高さの倍率 */
  pitch?: number;
  /** 自分以外が出した音なら true（小さくする） */
  others?: boolean;
};

/**
 * 効果音のしくみ。AudioContext は1つだけで、最初に画面に触れたときに使えるようにする。
 * 同時に鳴る音の数・間引き・距離・音量の設定を、ここで一手に受ける。音は Web Audio でその場で作る
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private readonly limiter = new VoiceLimiter();
  private readonly throttle = new Throttle();
  private readonly voices = new Map<number, GainNode>();
  private readonly ready: ((ctx: AudioContext, out: AudioNode) => void)[] = [];
  private listener = { x: 0, z: 0 };

  constructor() {
    onSoundSettings(() => this.applyVolume());
    if (typeof window === "undefined" || typeof AudioContext === "undefined") return;
    const unlock = (): void => {
      this.start();
      if (this.ctx?.state === "suspended") void this.ctx.resume();
      if (this.ctx?.state === "running") {
        window.removeEventListener("pointerdown", unlock, true);
        window.removeEventListener("touchend", unlock, true);
        window.removeEventListener("keydown", unlock, true);
      }
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("touchend", unlock, true);
    window.addEventListener("keydown", unlock, true);
  }

  private start(): void {
    if (this.ctx) return;
    try {
      const ctx = new AudioContext();
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const master = ctx.createGain();
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.noiseBuf = buf;
      this.applyVolume();
      for (const fn of this.ready) fn(ctx, master);
    } catch {
      this.ctx = null;
    }
  }

  private applyVolume(): void {
    const s = soundSettings();
    if (this.master) this.master.gain.value = finalVolume(s.master, s.sfx, s.muted);
  }

  /** 続けて鳴らす音（滝など）を作るとき使う。音が使えるようになったら fn が呼ばれる（out は音量の設定がかかる出口） */
  whenReady(fn: (ctx: AudioContext, out: AudioNode) => void): void {
    if (this.ctx && this.master) fn(this.ctx, this.master);
    else this.ready.push(fn);
  }

  /** 聞く人（自分）の位置。毎フレーム知らせる */
  setListener(x: number, z: number): void {
    this.listener.x = x;
    this.listener.z = z;
  }

  play(id: SoundId, o: PlayOpts = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noiseBuf) return;
    const s = soundSettings();
    if (finalVolume(s.master, s.sfx, s.muted) <= 0) return;
    if (ctx.state === "suspended") void ctx.resume();
    if (ctx.state !== "running") return;
    let vol = (SOUND_LEVEL[id] ?? 0.5) * (o.vol ?? 1) * (o.others ? OTHERS_LEVEL : 1);
    if (o.at) vol *= distanceGain(Math.hypot(o.at.x - this.listener.x, o.at.z - this.listener.z));
    if (vol <= 0.001) return;
    if (!this.throttle.allow(o.at || o.others ? `${id}@` : id, performance.now(), SOUND_GAP_MS[id] ?? AUDIO_RULES.defaultGapMs)) return;
    const jitter = NO_JITTER.includes(id) ? 1 : 1 + (Math.random() * 2 - 1) * AUDIO_RULES.pitchJitter;
    const voice = ctx.createGain();
    voice.gain.value = vol;
    voice.connect(this.master);
    const synth = new Synth(ctx, voice, ctx.currentTime + 0.005, (o.pitch ?? 1) * jitter, this.noiseBuf);
    SOUNDS[id](synth);
    const { id: vid, evicted } = this.limiter.add(ctx.currentTime, synth.end);
    this.voices.set(vid, voice);
    for (const old of evicted) this.stop(old);
    setTimeout(() => {
      this.voices.delete(vid);
      voice.disconnect();
    }, (synth.end + 0.1) * 1000);
  }

  /** 古い音をすばやく小さくして止める */
  private stop(id: number): void {
    const g = this.voices.get(id);
    if (!g || !this.ctx) return;
    this.voices.delete(id);
    g.gain.cancelScheduledValues(this.ctx.currentTime);
    g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
    setTimeout(() => g.disconnect(), 100);
  }
}

export const audio = new AudioEngine();
