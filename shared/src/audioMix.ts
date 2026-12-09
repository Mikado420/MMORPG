// 効果音の鳴らし方のルール（音を出す部分を除いた、計算だけ）。client の音のしくみが使う

export const AUDIO_RULES = {
  /** 同時に鳴らせる音の数。超えたら古い音から止める */
  maxVoices: 12,
  /** この距離（m）より遠い音は鳴らさない */
  hearRangeM: 30,
  /** 同じ音を続けて鳴らすときの、最短の間隔（ミリ秒）の初めの値 */
  defaultGapMs: 60,
  /** 音の高さのばらつき（±の割合） */
  pitchJitter: 0.04,
  /** 全体の音量の初めの値（0〜1） */
  defaultMaster: 0.7,
  /** 効果音の音量の初めの値（0〜1） */
  defaultSfx: 1,
} as const;

/** 聞こえる距離で音を小さくする倍率（0〜1）。近いほど大きく、遠いほど急に小さく、範囲の外は 0 */
export function distanceGain(distM: number, rangeM: number = AUDIO_RULES.hearRangeM): number {
  if (!(distM < rangeM)) return 0;
  const k = 1 - Math.max(0, distM) / rangeM;
  return k * k;
}

/** 実際に鳴らす音量（0〜1）。消してあるか、どれかが 0 なら 0 */
export function finalVolume(master: number, sfx: number, muted: boolean): number {
  if (muted) return 0;
  return clamp01(master) * clamp01(sfx);
}

export function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

/** 同じ音が短い間に何度も鳴るのを間引く。allow が true のときだけ鳴らす（鳴らしたら時刻を覚える） */
export class Throttle {
  private last = new Map<string, number>();

  allow(key: string, nowMs: number, gapMs: number = AUDIO_RULES.defaultGapMs): boolean {
    const prev = this.last.get(key);
    if (prev !== undefined && nowMs - prev < gapMs) return false;
    this.last.set(key, nowMs);
    return true;
  }
}

/**
 * 同時に鳴る音の数を数える。add すると、上限を超えた分の古い音の番号が返るので、呼び出し側が止める。
 * 音は鳴り終わる時刻（秒）が来たら数から外れる
 */
export class VoiceLimiter {
  private voices: { id: number; end: number }[] = [];
  private nextId = 1;

  constructor(private readonly max: number = AUDIO_RULES.maxVoices) {}

  get count(): number {
    return this.voices.length;
  }

  add(nowSec: number, durSec: number): { id: number; evicted: number[] } {
    this.voices = this.voices.filter((v) => v.end > nowSec);
    const evicted: number[] = [];
    while (this.voices.length >= this.max) evicted.push(this.voices.shift()!.id);
    const id = this.nextId++;
    this.voices.push({ id, end: nowSec + durSec });
    return { id, evicted };
  }
}
