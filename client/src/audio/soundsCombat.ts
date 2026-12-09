import type { SoundId } from "./audioConfig";
import type { SoundFn } from "./sounds";

type Ids = "swingSword" | "swingGreat" | "swingDual" | "bowShot" | "swingStaff" | "harp" | "hit" | "hitHeavy" | "crit" | "hurt" | "dodge" | "poison" | "down" | "revive";

/** 自分の攻撃（武器の振る音・当たった音・会心）と、自分が受ける音 */
export const combatSounds: Pick<Record<SoundId, SoundFn>, Ids> = {
  swingSword: (s) => s.noise(0, 0.16, 0.4, { freq: 1200, to: 3200, q: 1.2 }),
  swingGreat: (s) => {
    s.noise(0, 0.26, 0.45, { freq: 450, to: 1600, q: 0.9 });
    s.tone("sawtooth", 95, 0, 0.22, 0.12, { to: 60 });
  },
  swingDual: (s) => {
    s.noise(0, 0.08, 0.3, { freq: 2600, to: 4800, q: 1.5 });
    s.noise(0.075, 0.08, 0.3, { freq: 2300, to: 4400, q: 1.5 });
  },
  bowShot: (s) => {
    // 弓を引く音、そして放つ音
    s.noise(0, 0.12, 0.12, { freq: 500, to: 900, q: 2 });
    s.tone("sawtooth", 520, 0.12, 0.14, 0.2, { to: 210 });
    s.noise(0.12, 0.08, 0.28, { filter: "highpass", freq: 3000 });
  },
  swingStaff: (s) => {
    s.noise(0, 0.14, 0.2, { freq: 2000, to: 3500, q: 1.5 });
    s.tone("sine", 620, 0, 0.16, 0.2, { to: 940 });
    s.tone("triangle", 1250, 0.03, 0.12, 0.1);
  },
  harp: (s) => {
    [523, 659, 784].forEach((f, i) => s.tone("triangle", f, i * 0.05, 0.4, 0.22, { attack: 0.004 }));
  },
  hit: (s) => {
    s.tone("sine", 170, 0, 0.14, 0.7, { to: 60 });
    s.noise(0, 0.08, 0.4, { filter: "lowpass", freq: 900, q: 0.7 });
  },
  hitHeavy: (s) => {
    s.tone("sine", 220, 0, 0.24, 0.8, { to: 45 });
    s.noise(0, 0.16, 0.5, { filter: "lowpass", freq: 700, q: 0.7 });
    s.tone("square", 90, 0, 0.1, 0.12, { to: 50 });
  },
  crit: (s) => {
    s.tone("sine", 220, 0, 0.22, 0.7, { to: 45 });
    s.noise(0, 0.14, 0.45, { filter: "lowpass", freq: 800 });
    s.tone("sawtooth", 1800, 0.01, 0.16, 0.2, { to: 2800 });
    s.tone("sine", 2600, 0.03, 0.28, 0.22);
  },
  hurt: (s) => {
    s.tone("sawtooth", 230, 0, 0.18, 0.3, { to: 85 });
    s.noise(0, 0.12, 0.4, { filter: "lowpass", freq: 600 });
  },
  dodge: (s) => s.noise(0, 0.22, 0.4, { freq: 700, to: 2600, q: 0.8, attack: 0.05 }),
  poison: (s) => {
    s.tone("sine", 320, 0, 0.14, 0.2, { to: 170 });
    s.tone("sine", 260, 0.12, 0.14, 0.18, { to: 150 });
    s.noise(0, 0.22, 0.08, { freq: 900, q: 3 });
  },
  down: (s) => {
    s.tone("triangle", 330, 0, 0.9, 0.35, { to: 100 });
    s.tone("sine", 200, 0, 0.5, 0.5, { to: 50 });
    s.noise(0.05, 0.3, 0.3, { filter: "lowpass", freq: 500 });
  },
  revive: (s) => {
    [392, 523, 659, 784].forEach((f, i) => s.tone("sine", f, i * 0.09, 0.5, 0.26, { attack: 0.02 }));
    s.tone("triangle", 1568, 0.3, 0.5, 0.1, { attack: 0.03 });
  },
};
