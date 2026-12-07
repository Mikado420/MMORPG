// 風車の丘と農村の見た目の数値・色（見た目だけ。当たり判定には関係しない）。配置は shared/village.ts

/** 畑の区画（回転した格子。区画の間は畦道） */
export const FIELDS = {
  /** 格子の向き（ラジアン） */
  angle: 0.35,
  /** 1区画の大きさ（m） */
  cellW: 34,
  cellD: 22,
  /** 区画のまわりの畦道の幅（m） */
  path: 3,
  /** 丘らしさが 1 のときに畑になる区画の割合（中心ほど密になる） */
  density: 0.8,
  /** 農村の中心から、この半径（m）には畑を作らない（家と広場の場所） */
  villageClear: 48,
  /** 街道から、この距離（m）には畑を作らない */
  roadClear: 7,
  /** 麦の畝の間隔（m。quality=1 のとき）と、畝の1区切りの長さ（m） */
  rowGap: 2.2,
  rowSegment: 4,
  /** 石垣の1つの長さ（m）と、区画の辺に石垣がある割合 */
  wallSegment: 4.4,
  wallChance: 0.45,
} as const;

/** 畑の作物の色（地面の色に混ぜる）。0：黄金色の麦、1：青い麦、2：耕した土、3：牧草 */
export const CROP_COLORS = ["#D9B850", "#A7C25A", "#8A6A44", "#9DBE62"] as const;

export const HILLS_COLORS = {
  /** 丘の草の色（草原の色に混ぜる） */
  grass: "#9DB860",
  wheat: "#E3C35A",
  wheatDark: "#C29A3A",
  greenCrop: "#8DB850",
  greenCropDark: "#6E9A3E",
  wall: "#A9A498",
  wallDark: "#8E897E",
  // 風車
  millTower: "#E9E2D0",
  millBase: "#A8A292",
  millRoof: "#8A4E34",
  millDoor: "#6B4426",
  sailFrame: "#7A5634",
  sail: "#F4EEDC",
  // 農村の家
  houseWalls: ["#EADBB8", "#E3CFA8", "#EFE6D2"],
  houseRoof: "#B08A4A",
  houseTimber: "#7A5634",
  barnWall: "#B04A3A",
  barnRoof: "#5A4A40",
  door: "#6B4426",
  window: "#8EC8E8",
  hay: "#E2C25E",
  well: "#9C978C",
  water: "#5FB0D8",
} as const;

/** 風車の羽根の回る速さ（ラジアン/秒） */
export const WINDMILL_SPIN = 0.9;

/**
 * 区間ごとの空・霧・光（草原と風車の丘）。プレイヤーの位置の丘らしさで混ぜる。
 * 丘は、黄金色の麦畑に合わせて少し暖かい色にする
 */
export const HILLS_AMBIENCE = {
  fogColor: "#E8E2C8",
  skyTop: "#3874C8",
  fogStart: 200,
  fogEnd: 1050,
  skyLightGround: "#B0A870",
  sunColor: "#FFDFA6",
  sunIntensity: 1.08,
} as const;
