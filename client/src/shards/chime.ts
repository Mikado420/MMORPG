/**
 * 風の欠片の音：澄んだ短い音（三角波を、すっと減らす）。ブラウザは操作があるまで音を出せないので、
 * 音が使えない・まだ使えないときは何もしない。pitch が大きいほど高い音（近づくほど高くして知らせる）
 */
export class Chime {
  private ctx: AudioContext | null = null;

  play(pitch = 1, volume = 0.12): void {
    if (typeof window === "undefined" || typeof AudioContext === "undefined") return;
    try {
      this.ctx ??= new AudioContext();
      const ctx = this.ctx;
      if (ctx.state === "suspended") void ctx.resume();
      if (ctx.state !== "running") return;
      const t = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      gain.connect(ctx.destination);
      for (const [mult, vol] of [[1, 1], [1.5, 0.5]] as const) {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = 880 * pitch * mult;
        const g = ctx.createGain();
        g.gain.value = vol;
        osc.connect(g).connect(gain);
        osc.start(t);
        osc.stop(t + 0.75);
      }
    } catch {
      // 音が出せない環境では、見た目だけで知らせる
    }
  }
}
