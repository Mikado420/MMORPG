// 王都の飾り・町の人・夜の明かりの見た目の数値（見た目だけ）。置き場所と動きの数値は shared の capitalDecor.ts
import type { GraphicsLevel } from "../graphics";

/** 画質ごとに残す飾りの段（0 は低でも残す。shared の DecorTier） */
export const DECOR_TIER: Record<GraphicsLevel, 0 | 1 | 2> = { low: 0, mid: 1, high: 2 };

export const DECOR_LOOK = {
  trunk: "#7A5A3A",
  leaves: ["#6FA85A", "#5E9B52"],
  treeHeight: 3.4,
  /** 街灯・旗の柱・看板の柱 */
  iron: "#3C3F46",
  lampPole: 4.6,
  lampHead: "#F2E2A8",
  stone: "#BDB5A2",
  soil: "#6B4A32",
  flowers: ["#E2557A", "#F2C94C", "#F5F1E8", "#8E6CD8"],
  wood: "#8A5E3C",
  woodDark: "#6B4630",
  hoop: "#4B4B52",
  paper: "#F5EEDC",
  cloth: "#C9B88A",
  wheel: "#5A4030",
  /** 旗飾り：柱の高さ・線の中ほどのたるみ・旗の間隔・旗の大きさ（幅・長さ）・糸の太さ・旗の色 */
  poleHeight: 7.4,
  sag: 1.1,
  flagGap: 1.5,
  flagW: 0.8,
  flagH: 1.1,
  string: "#4A3A2A",
  flagColors: ["#D9453B", "#F2C94C", "#2F5FB8", "#F5F1E8"],
  /** 建物の壁の垂れ幕の色と大きさ */
  banner: ["#2F5FB8", "#B7332C"],
  bannerW: 1.4,
  bannerH: 4.2,
  /** 垂れ幕をかける家の割合 */
  bannerRate: 0.18,
} as const;

/** 町の人の見た目 */
export const FOLK_LOOK = {
  skin: "#F0C9A0",
  hair: ["#4A3020", "#B07A3A", "#2E2A2A", "#D8B060"],
  clothes: ["#B7523C", "#3E6FA8", "#5E9B52", "#8E5CA8", "#D8A23A", "#6C7A89"],
  trousers: "#5A4A3A",
  /** 見た目の大きさ（m）と、足の振り・体の揺れ */
  height: 1.7,
  swing: 0.5,
  bob: 0.05,
  stepRate: 6,
} as const;

/** 夜の明かりと、職人街の煙・火の明かり */
export const CITY_LIGHTS = {
  /** 家の窓の明かり：1軒あたりの窓の数の上限（画質ごと）と、明かりをつける家の割合 */
  windows: { low: 0, mid: 1, high: 2 },
  windowRate: 0.7,
  window: "#FFD27A",
  windowW: 0.9,
  windowH: 1.5,
  /** 街灯の頭の電球の大きさ、足元を照らす光の円（画質が低いと円は出さない） */
  bulb: 0.9,
  lampGround: 5,
  lamp: "#FFC966",
  /** 職人街の火の明かり（鍛冶場・調理場・調合室の戸口）の色 */
  fire: "#FF8A3A",
  fireSize: 1.6,
  /** 煙突の煙：1本あたりの粒の数（画質ごと）、上る高さ・速さ・粒の大きさ・色 */
  smokePuffs: { low: 3, mid: 5, high: 8 },
  smokeRise: 7,
  smokeSpeed: 1.1,
  smokeSize: 1.6,
  smoke: "#CFCAC2",
  smokeAlpha: 0.55,
} as const;
