// 鏡の湖と湖畔の村の見た目の数値・色（見た目だけ。当たり判定には関係しない）。配置は shared/lake.ts

/** 湖の敵の色 */
export const LAKE_ENEMY_LOOK = {
  frog: { body: "#5E8F4A", belly: "#E6E2B0", spot: "#3E6A34", eye: "#F2E06A", pupil: "#1A1A14", mouth: "#3A2A2A" },
  catfish: { body: "#4E5A58", belly: "#9AA49A", mouth: "#2A2626", eye: "#E8D27A", whisker: "#36302C", fin: "#3E4846" },
  spirit: { body: "#6EC8F0", head: "#9ADCF8", core: "#E8FCFF", eye: "#1E4A78", ring: "#C8F0FF" },
  /** 水の精霊が自分で光る強さ（0〜1） */
  spiritGlow: 0.45,
} as const;

/** 湖の敵の動きの見た目 */
export const LAKE_ENEMY_ANIM = {
  /** 水の精霊が浮かぶ高さ（m）と、上下にゆれる幅（m）・速さ */
  spiritHover: 0.7,
  spiritBob: 0.15,
  spiritBobSpeed: 2.2,
  /** 潜っているアギトの、水面からの深さ（m）と、構えたとき水面から出す高さ（m） */
  catfishDepth: 1.3,
  catfishSurface: 0.5,
  /** 体当たりで飛び出す高さ（m） */
  catfishLeap: 1.2,
  /** カエルが跳ねる速さと高さ（m） */
  frogHopSpeed: 9,
  frogHopHeight: 0.3,
} as const;

/** 舌の見た目（レイクトード）：口の高さ（m）と色・太さ */
export const TONGUE_LOOK = { height: 0.45, color: "#E87A9A", size: 0.16 } as const;

/**
 * 区間ごとの空・霧・光（鏡の湖）。プレイヤーの位置の湖らしさで混ぜる。
 * 静かで神秘的に：霧を白っぽく近くから出し、光を少し青く弱くする
 */
export const LAKE_AMBIENCE = {
  fogColor: "#DCE8EE",
  skyTop: "#8DB4D6",
  fogStart: 300,
  fogEnd: 2000,
  skyLightGround: "#86A49A",
  sunColor: "#F2F0E6",
  sunIntensity: 0.85,
} as const;

/** 地面の色（湖のまわりは湿った濃い緑、湿地はさらに暗く、ぬかるみの色を混ぜる） */
export const LAKE_GROUND = {
  damp: "#4E8048",
  marsh: "#4A6E40",
  mud: "#6E6040",
} as const;

/** 葦（湖岸と湿地）。count は quality=1 のときの株の数。株は clump 本ずつ寄り集まって生える */
export const REEDS = {
  count: 1000,
  clumpMin: 2,
  clumpMax: 5,
  clumpRadius: 1.6,
  color: "#7E9A4A",
  tip: "#8A6A3A",
  /** 1株の高さ（m）の範囲 */
  minHeight: 1.6,
  maxHeight: 2.6,
} as const;

/** 朝霧（プレイヤーのまわりに低く漂う、うすい霧の板）。count は quality=1 のときの枚数 */
export const MIST = {
  count: 14,
  /** 1枚の幅（m）と、高さの幅に対する割合、板の中心の地面・水面からの高さ（m） */
  size: 46,
  aspect: 0.24,
  height: 6,
  /** 板を並べる、プレイヤーを中心にした四角の1辺（m） */
  tile: 170,
  /** プレイヤーからこの距離（m）より近い板は消し、その倍の距離までで少しずつ濃くする */
  nearClear: 18,
  /** 不透明さの最大と、漂う速さ（m/秒） */
  alpha: 0.5,
  drift: 0.6,
  color: "#F4F8FA",
} as const;

/** 湖畔の村の建物・小物の色 */
export const LAKE_VILLAGE_COLORS = {
  walls: ["#D8D0BC", "#CFC6AE", "#E2DBC8"],
  timber: "#5E4A36",
  roof: "#4E6A78",
  roofAlt: "#6A5A48",
  door: "#5A3E28",
  window: "#9ED0E8",
  stilt: "#5A4630",
  plank: "#9A7A54",
  plankDark: "#7A5E40",
  net: "#C8BC98",
  fish: "#B8C4C8",
  sign: "#E8D8A8",
  pot: "#3A3A40",
  fire: "#FFB347",
  stone: "#9A968C",
  boat: "#7A5634",
  boatInside: "#A0805A",
  rope: "#C8B890",
  lantern: "#FFE08A",
} as const;

/** インプの石の輪（古い立ち石の輪と、赤紫の光の粒） */
export const FAIRY_RING_LOOK = { cap: "#8A8794", capGlow: "#5A4A70", stem: "#6E6B76", light: "#C060D8" } as const;
