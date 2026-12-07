// D2 湖底の遺跡の見た目だけに使う数値（ゲームの仕組みに関わる数値は shared/src/ruinMap.ts・ruinEnemies.ts に置く）

import type { DungeonLook } from "../cave/caveConfig";

/** 遺跡の景色：水の底のような青緑の暗がりに、古い石の床と壁。灯りは青い魔法の火 */
export const RUIN_LOOK: DungeonLook = {
  background: "#0A1A22",
  fogStart: 18,
  fogEnd: 58,
  light: "#BFE6F0",
  lightGround: "#1E3A40",
  lightIntensity: 0.8,
  sunIntensity: 0.3,
  floor: "#6E7A78",
  corridor: "#5E6A6A",
  rocks: ["#7E8A86", "#6A7674", "#8E9890"],
  wood: "#8A8E88",
  flame: "#7FE0FF",
  crystal: ["#5FD0C8", "#8FB8FF"],
  exitLight: "#BFF2FF",
  chestWood: "#5E6E70",
  chestGold: "#D8C070",
  cameraBeta: 1.0,
  cameraDistance: 12.5,
  openHalls: [0],
};

/** 遺跡の小物の色 */
export const RUIN_PROPS = {
  /** 仕掛け扉（石の板）と、その縁の模様 */
  door: "#8A8478",
  doorRune: "#7FE0FF",
  doorHeight: 3.4,
  doorDepth: 0.9,
  /** 扉が開くとき、床へ沈むのにかける時間（秒） */
  doorOpenSec: 1.2,
  /** 床のスイッチ（石の板と、光る模様。踏むと色が変わる） */
  switchStone: "#9A9488",
  switchOff: "#FFB060",
  switchOn: "#7FFFC8",
  /** 遺跡の入口の柱と梁、広間の柱 */
  pillar: "#A8A496",
  moss: "#5E7A4E",
  /** 舟着き場のまわりの湖面と、舟 */
  water: "#2E6A7A",
  boat: "#7A5634",
  boatInside: "#A0805A",
  /** 床の仕掛け（起動中の印と、作動したときの光） */
  trapWarn: "#FF7A3A",
  trapBurst: "#FFD08A",
  trapBurstSec: 0.45,
} as const;

/** 遺跡の敵の色（石兵・番人） */
export const RUIN_ENEMY_LOOK = {
  golem: { stone: "#8C887C", dark: "#6A665C", moss: "#5E7A4E", eye: "#7FE0FF" },
  guardian: { stone: "#B0A890", dark: "#857E6A", gold: "#D8C070", eye: "#FFE08A", core: "#7FE0FF" },
} as const;

/** 番人の光線・目・背中の弱点の見た目 */
export const GUARDIAN_FX = {
  beamColor: "#FFE6A0",
  /** 光線の太さと、床からの高さ（m） */
  beamWidth: 0.7,
  beamHeight: 1.0,
  /** 構えのとき光る目の位置（足元から、m）と大きさ */
  eyeY: 3.05,
  eyeZ: 0.5,
  eyeSize: 0.7,
  /** 背中の弱点（光る核）の位置と大きさ */
  coreY: 1.95,
  coreZ: -0.62,
  coreSize: 0.9,
  coreColor: "#7FFFE8",
} as const;
