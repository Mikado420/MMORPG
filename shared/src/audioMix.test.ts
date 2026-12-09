import { describe, expect, it } from "vitest";
import { AUDIO_RULES, Throttle, VoiceLimiter, clamp01, distanceGain, finalVolume } from "./audioMix.js";

describe("distanceGain", () => {
  it("近いほど大きく、範囲の外は 0", () => {
    expect(distanceGain(0)).toBe(1);
    expect(distanceGain(10)).toBeGreaterThan(distanceGain(20));
    expect(distanceGain(AUDIO_RULES.hearRangeM)).toBe(0);
    expect(distanceGain(100)).toBe(0);
    expect(distanceGain(AUDIO_RULES.hearRangeM - 0.5)).toBeGreaterThan(0);
  });
});

describe("finalVolume", () => {
  it("音量 0 か消してあるときは何も鳴らない（0）", () => {
    expect(finalVolume(0, 1, false)).toBe(0);
    expect(finalVolume(0.7, 0, false)).toBe(0);
    expect(finalVolume(0.7, 1, true)).toBe(0);
    expect(finalVolume(0.5, 0.5, false)).toBe(0.25);
    expect(clamp01(NaN)).toBe(0);
  });
});

describe("Throttle", () => {
  it("同じ音は間隔があくまで鳴らさず、別の音は鳴らす", () => {
    const t = new Throttle();
    expect(t.allow("hit", 1000, 50)).toBe(true);
    expect(t.allow("hit", 1020, 50)).toBe(false);
    expect(t.allow("swing", 1020, 50)).toBe(true);
    expect(t.allow("hit", 1050, 50)).toBe(true);
  });
});

describe("VoiceLimiter", () => {
  it("同時に鳴る音は上限まで。超えたら古い音から止める", () => {
    const v = new VoiceLimiter();
    const ids: number[] = [];
    for (let i = 0; i < AUDIO_RULES.maxVoices; i++) {
      const r = v.add(0, 10);
      expect(r.evicted).toEqual([]);
      ids.push(r.id);
    }
    const over = v.add(0.1, 10);
    expect(over.evicted).toEqual([ids[0]]);
    expect(v.count).toBe(AUDIO_RULES.maxVoices);
  });

  it("鳴り終わった音は数えない", () => {
    const v = new VoiceLimiter(2);
    v.add(0, 1);
    v.add(0, 1);
    expect(v.add(2, 1).evicted).toEqual([]);
    expect(v.count).toBe(1);
  });
});
