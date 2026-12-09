import type { SoundId } from "./audioConfig";
import type { SoundFn } from "./sounds";

/** 画面の音：ボタン・メニュー・タブ・売り買い・できない・知らせ */
export const uiSounds: Pick<Record<SoundId, SoundFn>, "click" | "menuOpen" | "menuClose" | "tab" | "buy" | "sell" | "deny" | "notice"> = {
  click: (s) => s.tone("triangle", 1100, 0, 0.05, 0.3, { to: 800 }),
  menuOpen: (s) => {
    s.tone("triangle", 520, 0, 0.12, 0.28, { to: 820 });
    s.noise(0, 0.1, 0.08, { freq: 2500, to: 4500 });
  },
  menuClose: (s) => s.tone("triangle", 800, 0, 0.12, 0.25, { to: 500 }),
  tab: (s) => {
    s.tone("triangle", 880, 0, 0.05, 0.25);
    s.tone("triangle", 1175, 0.04, 0.07, 0.2);
  },
  buy: (s) => {
    s.tone("triangle", 988, 0, 0.09, 0.3);
    s.tone("triangle", 1319, 0.07, 0.22, 0.3);
  },
  sell: (s) => {
    s.tone("triangle", 1319, 0, 0.09, 0.3);
    s.tone("triangle", 988, 0.07, 0.2, 0.3);
    s.noise(0, 0.05, 0.1, { freq: 5000, q: 2 });
  },
  deny: (s) => s.tone("square", 170, 0, 0.14, 0.18, { to: 120 }),
  notice: (s) => {
    s.tone("sine", 880, 0, 0.16, 0.22, { attack: 0.02 });
    s.tone("sine", 1320, 0.08, 0.2, 0.16, { attack: 0.02 });
  },
};
