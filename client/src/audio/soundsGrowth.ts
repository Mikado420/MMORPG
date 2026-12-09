import type { SoundId } from "./audioConfig";
import type { SoundFn } from "./sounds";

/** 育成（レベルアップ・振り分け・装備）と、拾う音 */
export const growthSounds: Pick<Record<SoundId, SoundFn>, "levelUp" | "allocate" | "equip" | "coin" | "material" | "chest" | "shard"> = {
  levelUp: (s) => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      s.tone("triangle", f, i * 0.1, 0.5, 0.3, { attack: 0.01 });
      s.tone("sine", f * 2, i * 0.1, 0.4, 0.1, { attack: 0.01 });
    });
  },
  allocate: (s) => {
    s.tone("triangle", 700, 0, 0.1, 0.28, { to: 1100 });
    s.tone("sine", 1500, 0.07, 0.14, 0.18);
  },
  equip: (s) => {
    s.tone("square", 900, 0, 0.04, 0.1);
    s.tone("sine", 1800, 0.01, 0.14, 0.18);
    s.noise(0, 0.06, 0.2, { freq: 3200, q: 2 });
  },
  coin: (s) => {
    s.tone("square", 1568, 0, 0.05, 0.1);
    s.tone("triangle", 2093, 0.05, 0.26, 0.28);
  },
  material: (s) => {
    s.tone("sine", 700, 0, 0.09, 0.28, { to: 1000 });
    s.noise(0, 0.05, 0.1, { freq: 2500, q: 2 });
  },
  chest: (s) => {
    s.noise(0, 0.3, 0.15, { freq: 300, to: 750, q: 4 });
    [1047, 1319, 1568, 2093].forEach((f, i) => s.tone("triangle", f, 0.3 + i * 0.07, 0.35, 0.22, { attack: 0.005 }));
  },
  // 風の欠片：澄んだ短い音（これまでの音と同じ）
  shard: (s) => {
    s.tone("triangle", 880, 0, 0.7, 0.9, { attack: 0.02 });
    s.tone("triangle", 1320, 0, 0.7, 0.45, { attack: 0.02 });
  },
};
