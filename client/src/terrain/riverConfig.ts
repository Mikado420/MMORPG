// 川の見た目の数値（当たり判定・位置は shared/src/rivers.ts）

export const RIVER_VIEW = {
  /** 川の中心線を並べ直す間隔（m）。粗いほど軽い */
  stepM: 10,
  /** 水の色と、流れの筋の色 */
  waterColor: "#4C9FD6",
  streakColor: "#E6F6FF",
  /** 水の不透明さ（0〜1） */
  alpha: 0.78,
  /** 流れの速さ（模様が1周する回数／秒） */
  flowSpeed: 0.35,
  /** 模様1回ぶんの川の長さ（m） */
  tileLengthM: 24,
  /** 模様の画像の大きさ（px） */
  textureSize: 128,
} as const;

/** 橋の見た目 */
export const BRIDGE_VIEW = {
  plank: "#9A6B3F",
  plankDark: "#7A4F2A",
  rail: "#6B4423",
  rope: "#5A4630",
  /** 橋の板の厚さ・手すりの高さ（m） */
  deckThickness: 0.35,
  railHeight: 1.1,
  /** 吊り橋 */
  suspensionWidth: 3,
  suspensionSag: 5,
  suspensionSegments: 28,
} as const;
