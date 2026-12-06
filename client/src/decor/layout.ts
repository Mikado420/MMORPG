import { CITY, ROAD } from "./decorConfig";

/** 王都の北門（x=0）から北へのびる街道の中心の x（m）。北門の所では x=0 で、北へ行くほどゆるく蛇行する */
export function roadX(z: number): number {
  const from = CITY.cz + CITY.radiusZ; // 北門の z
  const t = Math.min(1, Math.max(0, (z - from) / 60));
  return ROAD.sway * Math.sin(((z - from) / ROAD.wave) * Math.PI * 2) * t;
}

/** 街道の中心線からの横の距離（m）。北門より南（王都の中）は遠い値を返す */
export function roadDistance(x: number, z: number): number {
  if (z < CITY.cz + CITY.radiusZ - 6) return 9999;
  return Math.abs(x - roadX(z));
}

/** 王都の楕円の中での位置（0 が中心、1 が城壁の線） */
export function cityRatio(x: number, z: number): number {
  return Math.hypot((x - CITY.cx) / CITY.radiusX, (z - CITY.cz) / CITY.radiusZ);
}
