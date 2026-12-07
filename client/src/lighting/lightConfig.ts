import type { GraphicsLevel } from "../graphics";

// 空・影・色の仕上げの数値（見た目だけ）

/** 空：上は濃い青、地平線は霧の色。雲はゆっくり流れる */
export const SKY = {
  /** 空の上の色（区間ごとに hills/ambience.ts が混ぜる。草原はこの色） */
  top: "#2760C4",
  /** 空の大きさ（直径、m） */
  size: 4000,
  /** 上へ行くほど濃くなる曲がり具合（小さいほど早く濃くなる） */
  gradientPower: 0.3,
  /** 雲：流れる速さ・模様の細かさ・出る量（大きいほど少ない）・濃さ・色（明るい面と影の面） */
  cloudSpeed: [0.004, 0.0015],
  cloudScale: 0.9,
  cloudCut: 0.4,
  cloudAlpha: 0.9,
  cloudLit: "#FFFFFF",
  cloudShade: "#B9C6DA",
  /** 雲の模様の画像の大きさ（px）と細かさ（重ねる回数） */
  cloudTexSize: 256,
  cloudOctaves: 5,
  /** 太陽のにじみ：広い光と、芯の強さ */
  sunHalo: 0.3,
  sunCore: 0.95,
} as const;

/** 影：キャラのまわりだけに落とす。画質「低」は足元の丸い影だけ */
export const SHADOW = {
  /** 影を落とす範囲（プレイヤーの中心から、m）。範囲全体の幅は2倍 */
  range: 30,
  /** 影の濃さ（0 で真っ黒、1 で影なし） */
  darkness: 0.15,
  bias: 0.0006,
  normalBias: 0.03,
  /** 光の位置をプレイヤーからどれだけ離すか（m）と、影を計算する奥行き（m） */
  lightBack: 90,
  depth: 220,
  /** 影を落とす物を選び直す間隔（秒） */
  refreshSec: 0.25,
  /** 画質ごとの影の画像の大きさ（px）。low は丸い影だけ */
  byLevel: { low: 0, mid: 1024, high: 2048 } satisfies Record<GraphicsLevel, number>,
  /** 足元の丸い影：直径（m）・濃さ（0〜1。低は影の代わり、中・高は影を補う）・地面からの浮かせ（m） */
  blobSize: 1.5,
  blobAlpha: { low: 0.38, mid: 0.2, high: 0.2 } satisfies Record<GraphicsLevel, number>,
  blobLift: 0.06,
} as const;

/** 色の仕上げ：コントラストと彩度を少し上げて、アニメ調の明るい色合いにする */
export const GRADE = {
  contrast: 1.18,
  exposure: 1.05,
  /** 彩度（0 が元のまま。プラスで鮮やか） */
  saturation: 22,
} as const;
