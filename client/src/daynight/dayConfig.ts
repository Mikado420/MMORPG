// 昼と夜の見た目の数値（ゲームの仕組みに関わる時刻の数値は shared/dayNight.ts）

/** 夜の空・霧・光。昼の色（区間ごとの色）から、夜の度合いに応じてここへ近づける。スマホでも見えるよう、暗くしすぎない */
export const NIGHT_LOOK = {
  fog: "#1C2A4E",
  skyTop: "#0A1636",
  ground: "#2A3858",
  /** 月明かり */
  sun: "#8FA6E0",
  sunIntensity: 0.45,
  hemiIntensity: 0.62,
  /** 夜の度合い 1 のとき、昼の色をどれだけ夜の色に置きかえるか（0〜1） */
  strength: 0.88,
  /** 朝と夕方のあいだ、霧にかける暖かい色と、その強さ */
  twilightFog: "#E89A6A",
  twilightStrength: 0.4,
} as const;

/** 空の夜の演出：星の細かさ・明るさ、聖域の光（北西の空の緑の光） */
export const NIGHT_SKY = {
  starScale: 260,
  starDensity: 0.006,
  starBrightness: 1.1,
  /** 雲の色を夜にどれだけ暗くするか（0〜1） */
  cloudDim: 0.8,
  glowColor: "#4DFFB0",
  /** 北西の向き（x：東、z：北）。聖域は大陸の北西の端 */
  glowDir: [-0.7071, 0.25, 0.7071],
  glowStrength: 0.55,
  /** 光のひろがり（大きいほど細い） */
  glowSharpness: 5,
} as const;

/** 夜の灯り（街の窓・街灯。水晶の光は landmarks/landmarkConfig.ts） */
export const NIGHT_LIGHTS = {
  window: "#FFD27A",
  lamp: "#FFC966",
  /** 街灯は噴水のふちからこの距離（m）の円に並べる。足元を照らす光の円の半径（m） */
  lampRadius: 14,
  lampGroundRadius: 6,
  lampCount: 8,
  lampPoleHeight: 4.2,
} as const;

/** 昼夜の印：時間帯ごとの絵文字・名前・背景色 */
export const DAY_BADGE = {
  day: { icon: "☀", label: "昼", bg: "rgba(255, 190, 60, 0.75)" },
  dusk: { icon: "☀", label: "夕方", bg: "rgba(235, 120, 70, 0.75)" },
  night: { icon: "☾", label: "夜", bg: "rgba(40, 60, 130, 0.8)" },
  dawn: { icon: "☾", label: "朝", bg: "rgba(210, 140, 120, 0.75)" },
} as const;
