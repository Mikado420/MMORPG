// ミニマップと大きな地図の見た目の数値（動きの数値ではないので client に置く）

/** 地図の元の絵：高さデータを何マスおきに読むか（2 なら 500×500 の絵） */
export const MAP_IMAGE_STEP = 2;

/** 地図の元の絵の海・湖・崖の色 */
export const MAP_COLORS = {
  sea: "#2F6C9A",
  seaDeep: "#1F4C78",
  lake: "#4A8DBB",
  /** 場所のしるしの色 */
  town: "#F7E39A",
  sight: "#FFD36B",
  chest: "#C98A3B",
  dungeon: "#B8433A",
  outline: "#2C1A0F",
  self: "#FFFFFF",
  enemy: "#E8453C",
  player: "#4AA3FF",
} as const;

/** ミニマップ */
export const MINIMAP = {
  /** 画面での直径（px。スマホで約120） */
  size: 120,
  /** 見える範囲の直径（m） */
  viewM: 200,
  /** この距離（m）以内の敵・ほかのプレイヤーだけ点を出す */
  dotRangeM: 60,
  /** 絵を描きなおす間隔（秒。毎フレームは描かない） */
  redrawSec: 0.1,
  /** 点・しるしの大きさ（px） */
  dotPx: 3,
  markPx: 5,
} as const;

/** 大きな地図（メニューのタブ） */
export const WORLD_MAP = {
  /** 地図の絵の内部の大きさ（px。画面では高さに合わせて縮む） */
  canvasPx: 640,
  fontPx: 20,
  townFontPx: 24,
  markPx: 9,
} as const;
