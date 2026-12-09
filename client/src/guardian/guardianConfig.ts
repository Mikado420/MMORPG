// D4 大樹の守護神の戦いの場の見た目だけに使う数値（ゲームの仕組みに関わる数値は shared/src/guardian.ts・guardianEnemies.ts に置く）

import type { DungeonLook } from "../cave/caveConfig";

/** 戦いの場の景色：聖域の奥の、苔むした石の円い広場。青緑のやわらかい光 */
export const GUARDIAN_LOOK: DungeonLook = {
  background: "#0E2A2C",
  fogStart: 26,
  fogEnd: 80,
  light: "#D2F6EC",
  lightGround: "#2E5A54",
  lightIntensity: 0.95,
  sunIntensity: 0.45,
  floor: "#5E7C74",
  corridor: "#557068",
  rocks: ["#6E8C8A", "#5C7A76", "#7E9C98"],
  wood: "#5A4A36",
  flame: "#9FFFE6",
  crystal: ["#7FF0D8", "#B8F0FF"],
  exitLight: "#DFFFF4",
  chestWood: "#5E4A2E",
  chestGold: "#CDEFD8",
  // 広い広場と柱が見渡せるよう、少し高く遠くから
  cameraBeta: 0.95,
  cameraDistance: 15,
};

/** 広場の小物と、技の知らせの色 */
export const GUARDIAN_PROPS = {
  /** 柱（苔むした石）と、柱に巻く光る苔・結晶、柱の高さ（m） */
  pillar: "#8C9A96",
  pillarDark: "#667874",
  moss: "#5CC8A8",
  glow: "#9FFFE6",
  pillarHeight: 9,
  /** 広場の縁の光る苔の数（描く設定で減る）と、床の模様の輪 */
  edgeMoss: 36,
  ring: "#7FD8C0",
  /** 技の構えの知らせ（突進の道・薙ぎ払いの扇・踏みつけの円）と、根の範囲攻撃の印 */
  warn: "#FF7A4A",
  warnAlpha: 0.32,
  roots: "#7CE07A",
  rootSpike: "#6A4A2E",
  /** 森の咆哮：角の光と、柱の陰（安全な所）の印と、咆哮の波 */
  roarGlow: "#FFF6A8",
  shadow: "#3A6CFF",
  shadowLength: 7,
  wave: "#FFF6A8",
  /** 蔦の拘束 */
  vine: "#3E9A4A",
  vineLight: "#8FE36A",
} as const;

/** 守護神と森の精霊の色 */
export const GUARDIAN_ENEMY_LOOK = {
  body: "#8A7A5E",
  belly: "#B8A888",
  moss: "#4FB89A",
  mossLight: "#8FE3C0",
  antler: "#6A5038",
  antlerTip: "#9FFFE6",
  flower: ["#FFB8D8", "#FFF2A8", "#E8F0FF"],
  eye: "#CFFFF0",
  hoof: "#4A3E30",
  spirit: "#BFFFE8",
  spiritLeaf: "#6FD88A",
} as const;
