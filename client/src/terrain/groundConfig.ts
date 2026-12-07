import type { GraphicsLevel } from "../graphics";

// 地面の質感（模様）の見た目の数値（見た目だけ）
export const GROUND_TEX = {
  /** 模様の画像の大きさ（px。繰り返し貼る） */
  size: 256,
  /** 模様が1回で覆う広さ（m）。細かい模様と、繰り返しを目立たなくする大きい模様 */
  tileM: 6,
  bigTileM: 31,
  /** この距離（m）までは模様を見せ、遠くは色だけにして、ちらつきを防ぐ */
  fadeNear: 30,
  fadeFar: 170,
  /** 模様の濃さ（地面の種類ごと。大きいほどはっきり） */
  strength: { grass: 0.9, dirt: 1.1, rock: 1.0, cobble: 0.8 },
  /** 画質ごと：大きい模様も重ねるか、斜めから見たときのくっきり度 */
  byLevel: {
    low: { big: false, aniso: 1 },
    mid: { big: true, aniso: 2 },
    high: { big: true, aniso: 4 },
  } satisfies Record<GraphicsLevel, { big: boolean; aniso: number }>,
} as const;
