// 洞窟の見た目だけに使う数値（ゲームの仕組みに関わる数値は shared/src/caveMap.ts・cave.ts に置く）

export const CAVE_LOOK = {
  /** 背景と霧の色（奥が闇に溶ける） */
  background: "#0C0907",
  fogStart: 16,
  fogEnd: 52,
  /** 全体を照らす弱い光（松明の色に寄せる）と、上からの光 */
  light: "#FFD9A8",
  lightGround: "#3A2C22",
  lightIntensity: 0.75,
  sunIntensity: 0.25,
  /** 床と壁の岩の色 */
  floor: "#5A4C40",
  corridor: "#4E4238",
  rocks: ["#6E6458", "#5C5348", "#7A6E60"],
  /** 松明の柱と火、光る石、出口の光、宝箱 */
  wood: "#5A3E24",
  flame: "#FFB347",
  crystal: ["#9A7CFF", "#6FD8FF"],
  exitLight: "#CFEFFF",
  chestWood: "#7A4E26",
  chestGold: "#E8C85A",
  /** 見下ろすカメラ（外の大陸より少し上から。壁でキャラが隠れにくく、奥の弓兵も見える） */
  cameraBeta: 1.0,
  cameraDistance: 12,
} as const;
