import type { SoundFn } from "./sounds";

export type WorldSoundId =
  | "heal" | "charge"
  | "craftHit" | "cookSizzle" | "brewBubble" | "makeOk" | "makeNg" | "enhanceOk" | "enhanceNg"
  | "warp" | "gate" | "doorOpen" | "plank";

/** 癒し・溜め、生産、世界（石碑・入口・扉・吊り橋）の音 */
export const worldSounds: Record<WorldSoundId, SoundFn> = {
  // 癒しの回復：やわらかい上がる音
  heal: (s) => {
    s.tone("sine", 660, 0, 0.35, 0.25, { to: 880, attack: 0.03 });
    s.tone("sine", 990, 0.1, 0.4, 0.18, { attack: 0.03 });
  },
  // 溜め：短く上がる音（段階が上がるたびに高く鳴らす）
  charge: (s) => {
    s.tone("triangle", 330, 0, 0.18, 0.25, { to: 520 });
    s.noise(0, 0.12, 0.1, { freq: 2500, q: 3 });
  },
  // 鍛冶：槌が金属を叩く
  craftHit: (s) => {
    s.tone("square", 1800, 0, 0.05, 0.18, { to: 1200 });
    s.tone("sine", 2700, 0, 0.35, 0.3);
    s.tone("sine", 120, 0, 0.12, 0.6, { to: 60 });
    s.noise(0, 0.05, 0.4, { freq: 4500, q: 1 });
  },
  // 料理：肉の焼ける音
  cookSizzle: (s) => {
    s.noise(0, 0.5, 0.35, { filter: "highpass", freq: 4500, attack: 0.05 });
    s.noise(0, 0.5, 0.15, { freq: 2500, q: 0.7 });
  },
  // 調合：泡がはじける
  brewBubble: (s) => {
    [0, 0.07, 0.15].forEach((t, i) => s.tone("sine", 400 + i * 170, t, 0.1, 0.3, { to: 800 + i * 250 }));
  },
  // 生産の成功と失敗
  makeOk: (s) => {
    [659, 784, 1047].forEach((f, i) => s.tone("triangle", f, i * 0.08, 0.4, 0.28, { attack: 0.005 }));
  },
  makeNg: (s) => {
    s.tone("sawtooth", 200, 0, 0.3, 0.22, { to: 110 });
    s.noise(0, 0.2, 0.15, { filter: "lowpass", freq: 500 });
  },
  // 強化：澄んだ音（成功）と、くぐもった音（失敗）
  enhanceOk: (s) => {
    s.tone("sine", 1319, 0, 0.8, 0.35, { attack: 0.01 });
    s.tone("sine", 1760, 0.08, 0.8, 0.28, { attack: 0.01 });
    s.tone("sine", 2637, 0.16, 0.7, 0.18, { attack: 0.01 });
    s.noise(0, 0.1, 0.15, { freq: 5000, q: 2 });
  },
  enhanceNg: (s) => {
    s.tone("sine", 180, 0, 0.45, 0.45, { to: 70 });
    s.noise(0, 0.4, 0.25, { filter: "lowpass", freq: 350 });
  },
  // 石碑で移動：渦を巻いて消える
  warp: (s) => {
    s.tone("sine", 300, 0, 0.8, 0.3, { to: 1400, attack: 0.3 });
    s.tone("triangle", 450, 0.05, 0.8, 0.2, { to: 2100, attack: 0.3 });
    s.noise(0, 0.8, 0.2, { freq: 800, to: 4000, q: 2, attack: 0.4 });
  },
  // ダンジョンの入口に入る：重い扉と、空洞に響く音
  gate: (s) => {
    s.tone("sine", 100, 0, 0.5, 0.6, { to: 55 });
    s.noise(0, 0.5, 0.3, { filter: "lowpass", freq: 600, to: 250 });
    s.tone("triangle", 330, 0.15, 0.6, 0.1, { to: 250 });
  },
  // 扉や仕掛けが開く：石が擦れて動く
  doorOpen: (s) => {
    s.noise(0, 0.9, 0.4, { freq: 250, to: 500, q: 1.5, attack: 0.1 });
    s.tone("sawtooth", 60, 0, 0.9, 0.25, { to: 90, attack: 0.1 });
    s.tone("sine", 70, 0.85, 0.3, 0.6, { to: 40 });
  },
  // 吊り橋を渡る：板がきしむ
  plank: (s) => {
    s.tone("triangle", 190, 0, 0.1, 0.4, { to: 120 });
    s.noise(0, 0.07, 0.3, { freq: 900, q: 2 });
    s.tone("sawtooth", 420, 0.03, 0.09, 0.07, { to: 330 });
  },
};
