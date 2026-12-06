// 見た目だけに使う仮の数値（ゲームの仕組みに関わる数値は shared/ に置く）
export const SCENE = {
  skyColor: "#8EC5EA",
  groundColor: "#5E8C46",
  groundSize: 2000,
  fogStart: 300,
  fogEnd: 1200,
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

// 地形の見た目・重さに関わる数値（スマホで重いときは URL に ?lod=0.6 のように付けて粗くできる）
export const TERRAIN = {
  /** 1つの区画の大きさ（マス数）。1000 を割り切れ、LOD の間隔でも割り切れる数 */
  chunkCells: 50,
  /** LOD ごとの頂点の間隔（マス数）。0 が一番細かい */
  lodSteps: [1, 2, 5, 10],
  /** 区画の中心からの距離（m）。この距離を超えたら次の LOD に切り替える */
  lodDistances: [110, 240, 480],
  /** 切り替えの行き来がちらつかないための余裕（m） */
  lodHysteresis: 20,
  /** これより遠い区画は描かない（m）。霧の終わりより少し先 */
  drawDistance: 1250,
  /** 1フレームに作り直してよい区画の数 */
  rebuildsPerFrame: 3,
  /** 区画のすき間を隠すスカートの深さ（LOD の間隔 × この値、m） */
  skirtPerStep: 4,
  seaColor: "#2F7FB5",
  lakeColor: "#3A8FC4",
  waterAlpha: 0.7,
  /** 海の水面の広さ（m）。大陸の外まで届かせる */
  seaSize: 6000,
  /** 湖の水面の粗さ（マス数） */
  lakeStep: 4,
} as const;
