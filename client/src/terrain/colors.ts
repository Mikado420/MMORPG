import { LAKE_LEVEL } from "@mmorpg/shared";

type Rgb = readonly [number, number, number];

function hex(s: string): Rgb {
  const n = parseInt(s.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const SEABED = hex("#B7AA7E");
const SAND = hex("#D9C98F");
const GRASS_LOW = hex("#6FA14F");
const GRASS_HIGH = hex("#4A7A3A");
const ROCK = hex("#8B867B");
const SNOW = hex("#F1F4F8");

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * 高さと傾き（法線の y 成分。1 で平ら）から地面の色を決める。
 * 海岸は砂、低い所は明るい緑、高い所は暗い緑・岩・雪。
 */
export function groundColor(height: number, normalY: number): Rgb {
  let c = mix(GRASS_LOW, GRASS_HIGH, smooth(30, 160, height));
  c = mix(SEABED, c, smooth(-2, 0, height)); // 海の底
  c = mix(SAND, c, smooth(2, 7, height)); // 浜辺
  if (height > LAKE_LEVEL - 8 && height < LAKE_LEVEL + 2) {
    c = mix(SAND, c, smooth(LAKE_LEVEL - 2, LAKE_LEVEL + 3, height)); // 湖畔
  }
  c = mix(c, ROCK, Math.max(smooth(0.9, 0.7, normalY), smooth(170, 260, height) * 0.8));
  c = mix(c, SNOW, smooth(300, 340, height) * smooth(0.55, 0.85, normalY));
  return c;
}
