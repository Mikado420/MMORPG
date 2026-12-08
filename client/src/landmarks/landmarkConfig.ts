// 遠くから見える目印の位置・大きさ・色（見た目だけ。当たり判定はない）
// 位置は地形図スクリプト tools/map-01-terrain.py の座標（マスの番号。列, 行）

export type Cell = readonly [number, number];

/** 遠くの目印は霧に隠れないので、色を霧の色に少し寄せて、空気が霞んだ感じにする（0〜1） */
export const HAZE = { lit: 0.3, glow: 0.12, hill: 0.55 } as const;

/** 遠くの丘の色（霧に寄せて使う） */
export const HILL_COLOR = "#5E8C46";

/** 目印に使う色 */
export const LM_COLORS = {
  trunk: "#6B4A2A",
  crown: ["#8FD070", "#A8E58A", "#C9F2A5"],
  mote: "#F4FFD2",
  fall: "#EAF8FF",
  mist: "#FFFFFF",
  rainbow: ["#FF6B6B", "#FFB347", "#FFE066", "#5BD68A", "#4DABF7", "#B197FC"],
  rock: "#7A6A55",
  rockDark: "#5E5143",
  rockTree: "#4E8E58",
  rockGrass: "#7FC48A",
  crystal: ["#7FDCFF", "#A8EFFF", "#5CC8F0"],
  bone: "#EFE9DA",
  stone: "#A7A39A",
  stoneGlow: "#B9F3FF",
  ruin: "#8C8475",
  ruinLight: "#CDBF94",
  pillar: "#B9B2A3",
  sea: "#8D8A83",
} as const;

/** 古樹（大陸のどこからでも見える巨木） */
export const ANCIENT_TREE = {
  cell: [440, 118] as Cell,
  trunkHeight: 95,
  trunkBottom: 20,
  trunkTop: 10,
  crownDiameter: 100,
  crownLift: 25,
  /** 足元の遠い丘の大きさ（m） */
  hillRadius: 420,
  hillDepth: 420,
  /** 光の粒の数 */
  motes: 14,
} as const;

/** 大滝と虹（霧の渓谷の北端） */
export const WATERFALL = {
  cell: [880, 85] as Cell,
  width: 16,
  height: 85,
  /** 滝の上の高さ（地面から、m） */
  topLift: 28,
  hillRadius: 300,
  hillDepth: 460,
  rainbowRadius: 46,
  rainbowThickness: 1.1,
  rainbowGap: 2.4,
} as const;

/** 浮遊岩：[マスの列, 行, 大きさ]。地面からの高さは hover + 大きさ × hoverPerSize */
export const FLOATING_ROCKS: ReadonlyArray<readonly [number, number, number]> = [
  [70, 200, 11],
  [190, 55, 9],
  [215, 185, 7],
  [760, 120, 12],
  [960, 230, 8],
];
export const FLOATING = { radiusPerSize: 2.2, hover: 60, hoverPerSize: 4 } as const;

/** 魔晶：[列, 行, 大きさ] */
export const CRYSTALS: ReadonlyArray<readonly [number, number, number]> = [
  [815, 200, 1.0],
  [905, 300, 0.9],
  [850, 260, 0.8],
  [930, 470, 1.0],
  [845, 545, 0.8],
  [110, 165, 0.8],
];
export const CRYSTAL = { height: 26, thickness: 5 } as const;

/** 古竜の骨（草原と風車の丘の境） */
export const DRAGON_BONES = {
  from: [680, 470] as Cell,
  to: [765, 470] as Cell,
  /** マスの長さ（2m）より縮めて、骨の大きさにする倍率 */
  scale: 0.5,
  ribs: 7,
  ribRadius: 15,
  skull: 12,
} as const;

/** 環状列石（草原の小丘） */
export const STONE_RING = { cell: [335, 600] as Cell, radius: 13, stones: 10, height: 4.6 } as const;

/** 湖の遺跡の尖塔（D2 の入口の小島）と、湖に沈んだ柱 */
export const LAKE_SPIRE = { cell: [150, 470] as Cell, height: 62, islandRadius: 20 } as const;
export const SUNKEN_PILLARS: readonly Cell[] = [
  [110, 380],
  [130, 395],
  [205, 430],
  [95, 455],
];

/** 海の岩柱と、西の入り江の岩のアーチ */
export const SEA_STACKS: readonly Cell[] = [
  [30, 905],
  [55, 935],
  [985, 600],
  [965, 640],
  [700, 985],
];
export const ROCK_ARCH = { cell: [20, 690] as Cell, span: 20, height: 24 } as const;

/** 昼夜での目印の見た目：魔晶の光り方は昼が弱く夜に最大。夜の光の円（魔晶のまわりのほのかな照らし）の色・大きさ（魔晶の大きさに対する割合）・濃さ */
export const LANDMARK_NIGHT = {
  crystalDay: 0.55,
  haloColor: "#7FD8FF",
  haloRadiusPerSize: 0.9,
  haloAlpha: 0.28,
} as const;
