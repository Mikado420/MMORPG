// 見た目だけに使う仮の数値（ゲームの仕組みに関わる数値は shared/ に置く）
export const SCENE = {
  skyColor: "#8EC5EA",
  groundColor: "#5E8C46",
  groundSize: 2000,
  fogStart: 80,
  fogEnd: 400,
  cameraDistance: 40,
  cameraBeta: 1.3,
} as const;

// カメラ・操作の見た目まわりの数値
export const CAMERA = {
  distance: 12,
  beta: 1.15,
  minBeta: 0.3,
  maxBeta: Math.PI / 2 - 0.05,
  /** 注視点の高さ（キャラの足元から） */
  targetHeight: 1.4,
  /** 画面のドラッグ1pxあたりの回転（ラジアン） */
  rotateSpeed: 0.005,
  /** 追従のなめらかさ（大きいほど速く追いつく） */
  followSharpness: 12,
} as const;

// スマホ操作の見た目・操作感の数値
export const TOUCH = {
  /** スティックの外円の半径（px） */
  stickRadius: 56,
  /** この割合より小さい傾きは無視する（0〜1） */
  deadZone: 0.15,
  /** 右側スワイプの感度（ドラッグ1pxぶんの倍率） */
  swipeScale: 1,
} as const;

// 通信のずれを目立たなくするための見た目の数値
export const NET_VIEW = {
  /** 自分の位置がサーバーの結果で直されたとき、ずれを消す速さ（大きいほど速い） */
  correctionSharpness: 10,
  /** これより大きくずれたら、なめらかにせず一気に直す（m） */
  snapDistance: 4,
} as const;
