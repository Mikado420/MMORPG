import type { GraphicsLevel } from "../graphics";

// 草・小石・花の見た目の数値（見た目だけ）
export const GRASS = {
  /** 草を敷く区画の1辺（m）。区画ごとに作り、遠ざかったら捨てる */
  tileM: 16,
  /** 1フレームに作ってよい区画の数 */
  tilesPerFrame: 1,
  /** 草の根元の暗さ・先の明るさ（地面の色にかける倍率） */
  baseShade: 0.74,
  tipShade: 1.15,
  /** 地面の色にかける明るさ（草は地面より少し明るく見せる） */
  tintBoost: 1.2,
  /** 1束の草の本数・高さ（m）・幅（m）・外への傾き（m）・束の広がり（m） */
  bladesPerTuft: 7,
  bladeHeight: [0.35, 0.75],
  bladeWidth: 0.1,
  bladeLean: 0.12,
  tuftRadius: 0.22,
  /** 束ごとの大きさのばらつき（横・縦の倍率の範囲） */
  scaleXZ: [0.8, 1.3],
  scaleY: [0.7, 1.5],
  /** 大きな草の束：出る割合と、大きさの倍率 */
  bunchChance: 0.08,
  bunchScale: 1.8,
  /** 風：揺れの大きさ（m）と速さ。揺れは草の先ほど大きい */
  windAmp: 0.4,
  windSpeed: 1.7,
  /** 草を生やさない地面の割合（土・岩が多い所には生やさない） */
  maxBareRatio: 0.45,
  /** 地面の平らさ（法線の y 成分）がこれより小さい斜面には生やさない */
  minFlat: 0.82,
  /** 海・浜辺より高い所だけに生やす（m） */
  minHeight: 3,
  /** 小石と花：1m² あたりの数（画質の倍率をかける） */
  pebbleDensity: 0.05,
  flowerDensity: 0.04,
  pebbleSize: [0.08, 0.24],
  pebbleColors: ["#8E8A80", "#A39E92", "#76726A", "#B2AC9C"],
  flowerColors: ["#FFFFFF", "#FFD84A", "#F48FB6", "#B58CE8", "#FF7A5A"],
  flowerHeight: [0.22, 0.42],
  stemColor: "#4E8A3C",
  /** 画質ごと：草の束の密度（1m² あたり）と、草を描く距離（m）。0 なら草なし */
  byLevel: {
    low: { density: 0.45, radius: 20, extras: 0.5 },
    mid: { density: 1.0, radius: 30, extras: 1 },
    high: { density: 1.8, radius: 36, extras: 1.5 },
  } satisfies Record<GraphicsLevel, { density: number; radius: number; extras: number }>,
} as const;
