// 風車の丘と農村の配置（B6）。建物・風車・畑は見た目だけで、当たり判定はない。
// 座標は m（x：東、z：北）。地形図スクリプトの農村（マス x=700、y=722）と風車の丘のあたり

/** 農村の中心（広場） */
export const VILLAGE_X = 400;
export const VILLAGE_Z = -445;

/**
 * 風車の丘の区間の形：畑の地帯の中心と、区間の重みが 1（丘の中）になる半径・0（草原）になる半径（m）。
 * 境目は曲線でゆらし（HILLS_EDGE_WOBBLE）、間の帯で見た目をなめらかに混ぜる
 */
export const HILLS_CX = 530;
export const HILLS_CZ = -360;
export const HILLS_INNER_R = 200;
export const HILLS_OUTER_R = 360;
/** 境目のゆらぎの幅（m） */
export const HILLS_EDGE_WOBBLE = 35;

/** 0〜1 をなめらかにつなぐ */
function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * 風車の丘らしさ（0：草原 〜 1：丘の中）。空・霧・光・地面の色・木や畑の多さを混ぜるのに使う。
 * 境目はまっすぐにせず、角度でゆらした円にする
 */
export function hillsWeight(x: number, z: number): number {
  const dx = x - HILLS_CX;
  const dz = z - HILLS_CZ;
  const a = Math.atan2(dz, dx);
  const wobble = HILLS_EDGE_WOBBLE * (0.6 * Math.sin(3 * a + 0.7) + 0.4 * Math.sin(5 * a + 2.1));
  return smoothstep(HILLS_OUTER_R, HILLS_INNER_R, Math.hypot(dx, dz) + wobble);
}

/** 農村の家（村の中心からの位置。w・d・h は幅・奥行き・壁の高さ。priority は設定で減らすときの順） */
export interface FarmHouseDef {
  dx: number;
  dz: number;
  w: number;
  d: number;
  h: number;
  /** 納屋（赤い大きな建物） */
  barn?: boolean;
  priority: number;
}

export const FARM_HOUSES: readonly FarmHouseDef[] = [
  { dx: -22, dz: 8, w: 8, d: 7, h: 4, priority: 0 },
  { dx: 20, dz: 14, w: 8, d: 7, h: 4, priority: 0 },
  { dx: -6, dz: -24, w: 14, d: 10, h: 6, barn: true, priority: 0 },
  { dx: 26, dz: -14, w: 7, d: 6, h: 3.8, priority: 1 },
  { dx: -28, dz: -12, w: 7, d: 6, h: 3.8, priority: 1 },
  { dx: 4, dz: 30, w: 8, d: 7, h: 4, priority: 2 },
  { dx: -36, dz: 26, w: 7, d: 6, h: 3.8, priority: 3 },
];

/** 風車の位置（m）。priority は設定で減らすときの順（0 は必ず置く） */
export const WINDMILLS: ReadonlyArray<{ x: number; z: number; priority: number }> = [
  { x: VILLAGE_X + 34, z: VILLAGE_Z + 30, priority: 0 },
  { x: 281, z: -301, priority: 0 },
  { x: 541, z: -231, priority: 0 },
  { x: 661, z: -401, priority: 1 },
  { x: 461, z: -601, priority: 1 },
  { x: 560, z: -470, priority: 2 },
];
