// D3 古樹の根の迷宮の見た目だけに使う数値（ゲームの仕組みに関わる数値は shared/src/rootMap.ts・rootEnemies.ts に置く）

import type { DungeonLook } from "../cave/caveConfig";

/** 根の迷宮の景色：古樹の根のあいだの土の道。暗い緑の闇に、光る茸の青白い灯り */
export const ROOT_LOOK: DungeonLook = {
  background: "#0A120C",
  fogStart: 14,
  fogEnd: 50,
  light: "#CFEFC0",
  lightGround: "#26301E",
  lightIntensity: 0.78,
  sunIntensity: 0.25,
  floor: "#4A3E2C",
  corridor: "#3E3424",
  rocks: ["#5A4430", "#4A3826", "#6A5038"],
  wood: "#5A4430",
  flame: "#9AF0C8",
  crystal: ["#7FE8D0", "#C8A0F0"],
  exitLight: "#E6FFD0",
  chestWood: "#6A4A2A",
  chestGold: "#D8C870",
  cameraBeta: 1.0,
  cameraDistance: 12,
};

/** 根の迷宮の小物の色と大きさ */
export const ROOT_PROPS = {
  /** 通路の上にかかる根のアーチと、広間に立つ太い根 */
  root: ["#5E4632", "#4E3A28", "#6E543A"],
  moss: "#4E6E3A",
  /** 通路の上の根のアーチを置く間隔（m。描く設定が低いと間隔を広げる） */
  archStep: 9,
  /** 光る茸（傘と柄） */
  shroomCap: ["#7FE8D0", "#C8A0F0", "#E6F27A"],
  shroomStem: "#D8D0B8",
  /** 広間ごとの光る茸の数（描く設定で減る） */
  shroomsPerHall: 5,
  /** マッシドキングの胞子撒き（起動中の印） */
  sporeWarn: "#C86AF0",
} as const;

/** 根の迷宮の敵の色（マッシドキング・分身） */
export const ROOT_ENEMY_LOOK = {
  king: { stem: "#EEE4CE", cap: "#7A2E9A", spot: "#F0F27A", gill: "#D0B0D0", eye: "#F0FF8A", crown: "#E8C850", arm: "#DCD0B8" },
  clone: { stem: "#D8D4E4", cap: "#9A6ABA", spot: "#E0E8B0", gill: "#C8B8D8", eye: "#E0F0A0", crown: "#B8B0C8", arm: "#CCC8D8" },
  /** 傘が自分で光る強さ（0〜1）。分身は少し強く光らせて、王と見分けやすくする */
  kingGlow: 0.3,
  cloneGlow: 0.55,
} as const;

/** 古樹の根元の入口（外の大陸）の色 */
export const ROOT_GATE_COLORS = {
  root: ["#5E4632", "#4E3A28", "#6E543A", "#45331F"],
  dark: "#070504",
  moss: "#4E6E3A",
  shroom: "#7FE8D0",
  sign: "#8A6A44",
} as const;
