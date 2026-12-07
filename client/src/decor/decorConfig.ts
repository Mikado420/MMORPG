// 王都と草原の飾り（木立・花畑・城壁・城）の見た目の数値。当たり判定には関係しない。
// 王都の中心は shared の SPAWN_X, SPAWN_Z（地形図スクリプトの王都の城壁の楕円と同じ形）

import { SPAWN_X, SPAWN_Z } from "@mmorpg/shared";

/** 王都（城壁の楕円）。半径は東西・南北（m） */
export const CITY = {
  cx: SPAWN_X,
  cz: SPAWN_Z,
  radiusX: 150,
  radiusZ: 104,
  /** 石畳が敷かれる範囲（城壁の楕円に対する割合） */
  pavedRatio: 0.96,
  wallHeight: 11,
  wallThickness: 3.2,
  /** 城壁の1枚の長さの目安（m） */
  wallSegment: 9,
  /** 城壁の基礎を地面の下へ埋める深さ（m。坂でも宙に浮かないように） */
  wallFoot: 8,
  /** 門の幅（m）。門の位置は楕円のパラメータ角（北が π/2） */
  gateWidth: 16,
  gateAngles: [Math.PI / 2, Math.PI * 0.27, Math.PI * 0.73],
  /** 見張り塔を置く間隔（城壁の枚数） */
  towerEvery: 8,
  towerRadius: 4.2,
  towerHeight: 18,
  /** 城（出現位置の南側。遠くから見える目印） */
  castleOffsetZ: -44,
  castleWidth: 34,
  castleDepth: 22,
  castleHeight: 26,
  castleTowerHeight: 46,
} as const;

/** 草原の飾りを置く範囲（m）と、置く数（quality=1 のとき） */
export const MEADOW = {
  minX: -260,
  maxX: 400,
  minZ: -650,
  maxZ: 250,
  groves: 28,
  treesPerGrove: 9,
  groveRadius: 16,
  flowerPatches: 14,
  flowersPerPatch: 26,
  patchRadius: 9,
  /** 敵の出現位置・かかし・街道から、飾りを離す距離（m。敵の動きをじゃましない） */
  keepOutEnemy: 14,
  keepOutRoad: 7,
  /** 木が立てる土地の条件 */
  minHeight: 8,
  minNormalY: 0.93,
} as const;

/** 街道（王都の北門から北へのびる土の道） */
export const ROAD = {
  halfWidth: 3.2,
  /** 道の曲がり具合（m）と波の長さ（m） */
  sway: 14,
  wave: 120,
} as const;

/** 東門から風車の丘の農村を通り、丘の奥（洞窟の岩山のほう）へのびる街道の折れ線（m） */
export const EAST_ROAD: ReadonlyArray<readonly [number, number]> = [
  [92, -685],
  [150, -642],
  [220, -598],
  [290, -540],
  [350, -482],
  [400, -445],
  [470, -402],
  [560, -332],
  [640, -252],
  [700, -190],
];

/**
 * 北西の門から湖畔の村へ西へのびる街道の折れ線（m）。地形図の街道にそって、湖尻川は南の橋で渡る
 */
export const WEST_ROAD: ReadonlyArray<readonly [number, number]> = [
  [-92, -685],
  [-150, -652],
  [-240, -628],
  [-345, -612],
  [-470, -600],
  [-540, -584],
  [-586, -594],
  [-660, -540],
  [-730, -462],
  [-762, -446],
];

/** 飾りの色 */
export const DECOR_COLORS = {
  wall: "#EDE9DF",
  wallTop: "#CFC9B8",
  towerRoof: "#3F6FB0",
  castle: "#F4F0E6",
  castleShade: "#D8D2C2",
  castleRoof: "#3A62A8",
  gold: "#E8C85A",
  trunk: "#7A5634",
  leaf: ["#4F8F3F", "#5FA04A", "#3E7C38"],
  pine: "#2F6A3E",
  stem: "#4E8A3C",
  flowers: ["#FFFFFF", "#FFD84A", "#F48FB6", "#B58CE8"],
} as const;

/** 置く数の倍率。?deco=0.5 のように URL で指定できる。指定がなければ、スマホ（タッチ操作）は半分 */
export function decorQuality(): number {
  const v = Number(new URLSearchParams(window.location.search).get("deco"));
  if (new URLSearchParams(window.location.search).has("deco") && v >= 0) return Math.min(v, 2);
  return window.matchMedia("(pointer: coarse)").matches ? 0.5 : 1;
}
