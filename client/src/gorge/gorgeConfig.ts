// 霧の渓谷の見た目の数値・色（見た目だけ。当たり判定には関係しない）。区間・吊り橋・敵の決まりは shared/gorge.ts・gorgeEnemies.ts

/**
 * 霧の渓谷の空・霧・光。霧は濃い（遠くがかすむ）。草原などの霧を弱めた（D1）ぶん、ここだけ区間の設定で濃くする。
 * ミストドラゴンのそばは、さらに濃い（BOSS_MIST_AMBIENCE）
 */
export const GORGE_AMBIENCE = {
  fogColor: "#DDE5EA",
  skyTop: "#8CA6BC",
  fogStart: 14,
  fogEnd: 210,
  skyLightGround: "#7E8C88",
  sunColor: "#EEF1EC",
  sunIntensity: 0.62,
  skyLightIntensity: 0.55,
} as const;

export const BOSS_MIST_AMBIENCE = {
  fogColor: "#EEF2F4",
  skyTop: "#A6B8C6",
  fogStart: 2,
  fogEnd: 52,
  skyLightGround: "#8C9894",
  sunColor: "#E8ECEA",
  sunIntensity: 0.5,
  skyLightIntensity: 0.5,
} as const;

/** 地面の色（渓谷の草地は青みのある苔の緑、急な所は苔むした岩） */
export const GORGE_GROUND = { moss: "#587A55", rock: "#7C8680", wet: "#5E7468" } as const;

/** 漂う霧の板（湖の朝霧と同じ作り。谷のほうが濃く、背が高い） */
export const GORGE_MIST = {
  count: 18,
  size: 54,
  aspect: 0.34,
  height: 7,
  tile: 190,
  nearClear: 14,
  alpha: 0.62,
  drift: 1.1,
  color: "#F2F6F8",
} as const;

/** 苔むした岩・切り立った岩の柱の置き方（数は quality で増減） */
export const GORGE_SCENERY = {
  /** 探す範囲（マス）：渓谷の北東 */
  minCol: 740,
  maxCol: 985,
  minRow: 60,
  maxRow: 345,
  /** 格子の間隔（m）と、渓谷らしさ 1 のときに岩を置く確率 */
  spacing: 13,
  chance: 0.28,
  /** プレイヤーのまわりこの半径（m）の中だけ描く */
  viewRadius: 260,
  /** 岩の柱（谷の縁の切り立った岩壁）：置く間隔と大きさ */
  pillarSpacing: 22,
  pillarChance: 0.4,
  rebuildMove: 24,
} as const;

export const GORGE_COLORS = {
  rock: ["#7D8782", "#6C7873", "#8A9490"],
  moss: ["#5E8A56", "#4C7A4E", "#6E9A5C"],
  pillar: ["#74807C", "#66726E"],
  wood: "#7A6246",
  woodDark: "#5A4632",
  rope: "#B8A482",
  stone: "#9A9E98",
  glassFlag: "#C85A4A",
} as const;

/** 大滝の音（Web Audio の雑音）。大滝からの距離で音量が変わる */
export const WATERFALL_SOUND = {
  /** この距離（m）より近いと最大、この距離より遠いと無音 */
  nearM: 120,
  farM: 900,
  /** 最大の音量（0〜1）と、渓谷の中でさらに足す音量 */
  maxGain: 0.16,
  gorgeBonus: 0.05,
  /** ローパスの周波数（Hz。遠いほど低い） */
  freqNear: 1800,
  freqFar: 380,
} as const;

/** 敵の色 */
export const GORGE_ENEMY_LOOK = {
  eagle: { body: "#6E6A64", wing: "#4E4C48", belly: "#E6E2D8", beak: "#E8C85A", eye: "#F2D24A", talon: "#C8A04A" },
  lizard: { skin: "#6C7A62", belly: "#A8AE8E", rock: "#7C8680", moss: "#5E8A56", eye: "#F2D24A", spike: "#4E5A48" },
  harpy: { skin: "#E0C4A8", feather: "#7A5E9A", featherLight: "#B8A0D0", hair: "#3E2E4A", eye: "#FFE45A", talon: "#C8A04A" },
  crystal: { body: "#7FD0F0", core: "#E8FAFF", crystal: "#A8EFFF", eye: "#1E3A5A" },
  lord: { body: "#E8EEF2", wing: "#A8B8C8", crest: "#F2D878", beak: "#E8C85A", eye: "#4AB8F0", talon: "#C8A04A", mist: "#F4F8FA" },
  glow: 0.2,
} as const;

/** 敵の動きの見た目 */
export const GORGE_ENEMY_ANIM = {
  /** 羽ばたきの速さと上下の幅（m） */
  flapSpeed: 9,
  flapHeight: 0.18,
  /** 構えで高く上がる量（m）と、急降下で下がる量（m） */
  windupRise: 1.6,
  diveDrop: 2.4,
  /** 岩トカゲが岩の姿のとき、体を伏せる量（縦の倍率） */
  rockSquash: 0.7,
} as const;

/** ミストフェアリーの冷たい霧の輪の見た目 */
export const SCREECH_FX = { color: "#C8A0F0", sec: 0.6, ringHeight: 0.4, thickness: 0.35 } as const;
