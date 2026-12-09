import type { EnemySoundId } from "@mmorpg/shared";
import type { SoundFn } from "./sounds";

/** 敵の声（構え・突進・倒れたとき）と、ボスの知らせ */
export const enemySounds: Record<EnemySoundId | "bossAlert", SoundFn> = {
  // スライム：ぷにっとした、跳ねる低めの音
  enemySlime: (s) => {
    s.tone("sine", 160, 0, 0.14, 0.5, { to: 420 });
    s.tone("sine", 420, 0.12, 0.1, 0.3, { to: 200 });
  },
  // 獣：のどを鳴らすうなり
  enemyBeast: (s) => {
    s.tone("sawtooth", 120, 0, 0.35, 0.3, { to: 80, attack: 0.06 });
    s.tone("square", 62, 0, 0.35, 0.1);
    s.noise(0, 0.3, 0.2, { freq: 400, to: 250, q: 1.5, attack: 0.06 });
  },
  // ゴブリン：甲高いしわがれ声
  enemyGoblin: (s) => {
    s.tone("square", 380, 0, 0.1, 0.2, { to: 520 });
    s.tone("square", 520, 0.1, 0.14, 0.2, { to: 300 });
    s.noise(0, 0.24, 0.15, { freq: 1500, q: 3 });
  },
  // 虫や鳥：羽ばたき
  enemyWing: (s) => {
    for (let i = 0; i < 4; i++) s.noise(i * 0.06, 0.07, 0.3, { freq: 1400 + i * 150, q: 1.2 });
    s.tone("triangle", 900, 0, 0.25, 0.1, { to: 1300 });
  },
  // 骨：かちゃかちゃ
  enemyBone: (s) => {
    [0, 0.05, 0.11, 0.15].forEach((t, i) => {
      s.tone("square", 1500 + i * 230, t, 0.03, 0.14);
      s.noise(t, 0.03, 0.2, { freq: 4000, q: 2 });
    });
  },
  // 竜：長く低い咆哮
  enemyDragon: (s) => {
    s.tone("sawtooth", 95, 0, 0.9, 0.4, { to: 55, attack: 0.15 });
    s.tone("square", 47, 0, 0.9, 0.2);
    s.noise(0, 0.8, 0.35, { freq: 300, to: 700, q: 0.8, attack: 0.2 });
  },
  // 石や岩：ごつごつした低い音
  enemyGolem: (s) => {
    s.tone("sine", 80, 0, 0.35, 0.7, { to: 45 });
    s.noise(0, 0.3, 0.4, { filter: "lowpass", freq: 450, q: 1.5 });
    s.noise(0.05, 0.12, 0.2, { freq: 1100, q: 4 });
  },
  // 木や草や茸：きしむ、ふわっとした音
  enemyPlant: (s) => {
    s.noise(0, 0.3, 0.3, { freq: 700, to: 1400, q: 3, attack: 0.08 });
    s.tone("triangle", 200, 0, 0.3, 0.2, { to: 150 });
  },
  // 精霊や亡霊：澄んだ、ゆらぐ音
  enemySpirit: (s) => {
    s.tone("sine", 660, 0, 0.5, 0.25, { to: 520, attack: 0.1 });
    s.tone("sine", 664, 0, 0.5, 0.2, { to: 880, attack: 0.1 });
    s.noise(0, 0.4, 0.06, { freq: 3000, q: 5 });
  },
  // ボスの構え：低い鐘のような響きと、せまる音
  bossAlert: (s) => {
    s.tone("sine", 110, 0, 0.9, 0.8, { to: 100 });
    s.tone("triangle", 220, 0, 0.7, 0.35);
    s.tone("sawtooth", 70, 0, 0.5, 0.2, { to: 140, attack: 0.3 });
    s.noise(0, 0.5, 0.25, { freq: 300, to: 1500, q: 1, attack: 0.35 });
  },
};
