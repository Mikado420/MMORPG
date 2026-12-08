// 王都の家並み・城壁・凱旋門・城の見た目の数値（見た目だけ）。配置と当たり判定は shared の capitalLayout.ts・capitalHouses.ts
import type { GraphicsLevel } from "../graphics";

export const HOUSE_LOOK = {
  /** 壁の色（ピンク・黄色・クリーム・白・水色・桃色・薄緑） */
  walls: ["#F2C6C2", "#F3DA8E", "#F2E6CA", "#F7F3EC", "#BFD7E6", "#F2C9A2", "#CFE3CC"],
  /** 屋根の色（赤茶色が中心） */
  roofs: ["#B4533B", "#A2472F", "#C4683F", "#8F4B37"],
  /** 土台の石垣 */
  foundation: "#B9AF9A",
  /** 屋根の高さ（m）と、壁からのはみ出し */
  roofHeight: 3.4,
  roofOver: 0.8,
  /** 窓：ガラスの幅・高さ、窓の間の目安、1階の窓の下端の高さ（各階の床から） */
  glass: "#3E5872",
  frame: "#F4F0E6",
  windowW: 1.0,
  windowH: 1.7,
  windowSpacing: 2.5,
  sillY: 0.9,
  /** よろい戸の色・花の箱の色・花の色 */
  shutters: ["#4F7F5A", "#3F6A9A"],
  flowerBox: "#7A5232",
  flowers: "#E2557A",
  door: "#6B4426",
  /** 土台を地面の下へ埋める深さ（m） */
  foundationFoot: 1.5,
} as const;

/** 画質ごとの窓の数：正面だけ／正面と背面、よろい戸や花の箱を付けるか */
export const HOUSE_DETAIL: Record<GraphicsLevel, { backWindows: boolean; extras: boolean }> = {
  low: { backWindows: false, extras: false },
  mid: { backWindows: true, extras: false },
  high: { backWindows: true, extras: true },
};

export const CAPITAL_LOOK = {
  wall: "#EDE9DF",
  wallTop: "#CFC9B8",
  towerRoof: "#3A62A8",
  wallHeight: 11,
  /** 城壁の1枚の長さの目安（m）と、基礎を地面の下へ埋める深さ */
  wallSegment: 9,
  wallFoot: 10,
  towerHeight: 18,
  /** 凱旋門：高さ・アーチの高さ・上の塔 */
  archStone: "#EEE8DA",
  archShade: "#D6CDB8",
  archHeight: 22,
  archOpening: 13,
  archTowerHeight: 14,
  /** 紋章（左右対称の盾と翼）の色 */
  crestShield: "#2F5FB8",
  crestGold: "#E8C85A",
  crestWing: "#F7F4EE",
  /** 城 */
  castle: "#F4F0E6",
  castleShade: "#D8D2C2",
  castleRoof: "#3A62A8",
  castleHeight: 24,
  keepHeight: 62,
  gold: "#E8C85A",
  /** 城の土台（丘の頂上の石垣）を下へ伸ばす長さ */
  castleFoot: 30,
} as const;
