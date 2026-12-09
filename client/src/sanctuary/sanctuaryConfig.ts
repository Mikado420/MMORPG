// 守護神の聖域（D3）の見た目の設定。動きの数値は shared/src/sanctuary.ts・sanctuaryEnemies.ts

/**
 * 空・霧・光（hills/ambience.ts で混ぜる）。時が止まったような、青緑のやわらかい光。
 * 風の音（今は鳴らしていない）が消える静けさを、霧を薄く遠くまで見せることで出す
 */
export const SANCTUARY_AMBIENCE = {
  fogColor: "#A6E8DC",
  skyTop: "#5FB4BC",
  fogStart: 30,
  fogEnd: 320,
  skyLightGround: "#4E948C",
  sunColor: "#D2F6EC",
  sunIntensity: 0.6,
  skyLightIntensity: 0.66,
} as const;

/** 地面の色（光る苔の青緑。急な所は苔むした青灰色の岩） */
export const SANCTUARY_GROUND = { moss: "#4FB89A", mossLight: "#8FE3C0", rock: "#6E8C8A" } as const;

/** 聖域の景色：浮遊岩・光る苔・漂う光の粒（数は quality で増減） */
export const SANCTUARY_SCENERY = {
  /** 置く範囲：聖域の中心から（m） */
  radius: 170,
  /** 浮遊岩を置く格子の間隔（m）・置く確率・浮かぶ高さ（m。地面から） */
  rockSpacing: 24,
  rockChance: 0.45,
  rockMinHeight: 7,
  rockMaxHeight: 26,
  /** 光る苔の格子の間隔（m）・置く確率 */
  mossSpacing: 9,
  mossChance: 0.5,
  /** プレイヤーのまわりこの半径（m）の中だけ描く */
  viewRadius: 190,
  rebuildMove: 20,
  /** 光の粒：数・漂う範囲の半径（m）・上下の幅（m）・大きさ（m） */
  motes: 44,
  moteRadius: 34,
  moteRise: 5,
  moteSize: 0.34,
} as const;

export const SANCTUARY_COLORS = {
  rock: ["#6F8F8C", "#7C9A96", "#627F7E"],
  rockMoss: ["#4FB89A", "#5CC8A8"],
  crystal: "#9FFFE6",
  mossGlow: "#7FF0C8",
  mote: "#C8FFF0",
} as const;

/** 結界の見た目：切り通しをふさぐ、青白く揺らぐ光の壁 */
export const BARRIER_LOOK = {
  color: "#B8F5FF",
  height: 22,
  /** 地面から壁の下端までの低さ（m。坂でも地面にもぐって見えるように） */
  sink: 8,
  alpha: 0.34,
  shimmer: 0.09,
  shimmerSpeed: 1.6,
  tessellation: 40,
  posts: 9,
  postColor: "#E4FDFF",
} as const;

/** 森の番人の見た目 */
export const MOSS_GUARDIAN_LOOK = {
  stone: "#6D7A74",
  stoneDark: "#4F5C58",
  moss: "#5C9E64",
  mossLight: "#86C98A",
  eye: "#B8FFE0",
  glow: 0.12,
} as const;

/** 祭壇の見た目（D4 で守護神の入口になる） */
export const ALTAR_LOOK = { stone: "#8C9A96", stoneDark: "#667874", moss: "#5CC8A8", glow: "#9FFFE6" } as const;
