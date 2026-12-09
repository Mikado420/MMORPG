import type { SkillSoundId } from "@mmorpg/shared";
import type { SoundFn } from "./sounds";

/** スキルの音（アイコンの種類ごと）。通常攻撃より長く、厚みを持たせる */
export const skillSounds: Record<SkillSoundId, SoundFn> = {
  skillSlash: (s) => {
    s.noise(0, 0.22, 0.5, { freq: 900, to: 3600, q: 1 });
    s.noise(0.11, 0.2, 0.5, { freq: 900, to: 3600, q: 1 });
    s.tone("sawtooth", 180, 0, 0.18, 0.12, { to: 90 });
  },
  skillThrust: (s) => {
    s.noise(0, 0.18, 0.5, { freq: 600, to: 4200, q: 1.4, attack: 0.04 });
    s.tone("square", 140, 0.1, 0.16, 0.16, { to: 70 });
  },
  skillJump: (s) => {
    s.tone("sine", 260, 0, 0.22, 0.3, { to: 720 });
    s.noise(0.05, 0.26, 0.3, { freq: 500, to: 2400, q: 0.8, attack: 0.08 });
    s.tone("sine", 180, 0.28, 0.2, 0.5, { to: 50 });
  },
  skillGuard: (s) => {
    s.tone("square", 520, 0, 0.12, 0.16, { to: 360 });
    s.tone("triangle", 1040, 0, 0.35, 0.22);
    s.noise(0, 0.06, 0.35, { freq: 3500, q: 2 });
  },
  skillFire: (s) => {
    s.noise(0, 0.5, 0.45, { freq: 400, to: 1800, q: 0.7, attack: 0.08 });
    s.tone("sawtooth", 150, 0, 0.45, 0.2, { to: 320 });
    s.tone("sine", 90, 0.05, 0.4, 0.4, { to: 50 });
  },
  skillWater: (s) => {
    s.tone("sine", 500, 0, 0.3, 0.3, { to: 1300 });
    s.tone("sine", 750, 0.06, 0.3, 0.2, { to: 1700 });
    s.noise(0, 0.35, 0.25, { freq: 1800, to: 900, q: 2 });
  },
  skillWind: (s) => {
    s.noise(0, 0.45, 0.5, { freq: 500, to: 3000, q: 1.6, attack: 0.1 });
    s.noise(0.12, 0.3, 0.3, { freq: 3200, to: 1000, q: 1.2 });
  },
  skillEarth: (s) => {
    s.tone("sine", 110, 0, 0.45, 0.8, { to: 40 });
    s.noise(0, 0.4, 0.5, { filter: "lowpass", freq: 500, q: 0.7 });
    s.noise(0.08, 0.3, 0.25, { freq: 1200, q: 3 });
  },
  skillLight: (s) => {
    [1047, 1319, 1568].forEach((f, i) => s.tone("sine", f, i * 0.05, 0.6, 0.24, { attack: 0.02 }));
    s.tone("triangle", 2093, 0.12, 0.5, 0.12, { attack: 0.02 });
  },
  skillHeal: (s) => {
    [392, 523, 659, 784].forEach((f, i) => s.tone("sine", f, i * 0.07, 0.55, 0.24, { attack: 0.02 }));
    s.tone("triangle", 1568, 0.28, 0.45, 0.1, { attack: 0.03 });
  },
  skillBuff: (s) => {
    s.tone("triangle", 330, 0, 0.4, 0.3, { to: 660 });
    s.tone("triangle", 495, 0.08, 0.4, 0.25, { to: 990 });
    s.noise(0.1, 0.3, 0.12, { freq: 4000, q: 2 });
  },
  skillTrap: (s) => {
    s.tone("square", 220, 0, 0.05, 0.25, { to: 150 });
    s.tone("square", 330, 0.07, 0.06, 0.22);
    s.noise(0.07, 0.1, 0.3, { freq: 2800, q: 3 });
  },
  skillSummon: (s) => {
    s.tone("sine", 220, 0, 0.5, 0.3, { to: 440, attack: 0.15 });
    s.tone("triangle", 880, 0.25, 0.4, 0.2, { to: 1320, attack: 0.05 });
    s.noise(0.2, 0.3, 0.12, { freq: 2200, q: 4 });
  },
  skillShot: (s) => {
    s.tone("sawtooth", 900, 0, 0.18, 0.25, { to: 260 });
    s.noise(0, 0.12, 0.35, { filter: "highpass", freq: 3000 });
    s.tone("sine", 160, 0, 0.14, 0.4, { to: 70 });
  },
  skillShadow: (s) => {
    s.noise(0, 0.3, 0.3, { freq: 1500, to: 400, q: 2, attack: 0.05 });
    s.tone("sine", 200, 0, 0.3, 0.25, { to: 90 });
  },
  skillSong: (s) => {
    [523, 659, 784, 1047].forEach((f, i) => s.tone("triangle", f, i * 0.1, 0.45, 0.25, { attack: 0.005 }));
    s.tone("sine", 262, 0, 0.7, 0.2);
  },
};
