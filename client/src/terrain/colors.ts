import { FOREST_VILLAGE_X, FOREST_VILLAGE_Z, LAKE_LEVEL, forestDensity, forestDepth, gorgeWeight, hillsWeight, lakeWeight, marshWeight, sanctuaryWeight } from "@mmorpg/shared";
import { CITY, ROAD } from "../decor/decorConfig";
import { cityRatio, roadDistance } from "../decor/layout";
import { fieldAt } from "../hills/fields";
import { FOREST_GROUND } from "../forest/forestConfig";
import { GORGE_GROUND } from "../gorge/gorgeConfig";
import { CROP_COLORS, HILLS_COLORS } from "../hills/hillsConfig";
import { LAKE_GROUND } from "../lake/lakeConfig";
import { SANCTUARY_GROUND } from "../sanctuary/sanctuaryConfig";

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
const MEADOW_SUN = hex("#8DBB55"); // 日だまりの明るい黄緑
const MEADOW_DEEP = hex("#5E9A4A");
const FLOWER_TINT = hex("#9CC25C");
const DIRT = hex("#B59A6B");
const COBBLE = hex("#CFC9B9");
const COBBLE_DARK = hex("#B3AD9D");
const HILL_GRASS = hex(HILLS_COLORS.grass);
const CROPS = CROP_COLORS.map(hex);
const DAMP = hex(LAKE_GROUND.damp);
const MARSH = hex(LAKE_GROUND.marsh);
const MUD = hex(LAKE_GROUND.mud);
const FOREST_FLOOR = hex(FOREST_GROUND.floor);
const FOREST_DEEP = hex(FOREST_GROUND.deep);
const GORGE_MOSS = hex(GORGE_GROUND.moss);
const GORGE_ROCK = hex(GORGE_GROUND.rock);
const GORGE_WET = hex(GORGE_GROUND.wet);
const SANCT_MOSS = hex(SANCTUARY_GROUND.moss);
const SANCT_LIGHT = hex(SANCTUARY_GROUND.mossLight);
const SANCT_ROCK = hex(SANCTUARY_GROUND.rock);
/** これより東（m）・南には守護獣の聖域の区間がない（色の計算を省く） */
const SANCT_EAST_LIMIT = -500;
const SANCT_SOUTH_LIMIT = 380;
/** これより西（m）には霧の渓谷の区間がない（色の計算を省く） */
const GORGE_WEST_LIMIT = 40;
/** これより東（m）には湖の区間がない（色の計算を省く） */
const LAKE_EAST_LIMIT = -60;
/** これより南（m）には森の区間がない（色の計算を省く） */
const FOREST_SOUTH_LIMIT = -20;

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * 高さと傾き（法線の y 成分。1 で平ら）から地面の色を決める。
 * 海岸は砂、低い所は明るい緑、高い所は暗い緑・岩・雪。
 */
export function groundColor(height: number, normalY: number, x = 0, z = 0): Rgb {
  let c = mix(GRASS_LOW, GRASS_HIGH, smooth(30, 160, height));
  // 草原は、明るい黄緑と少し濃い緑をゆるやかな模様で混ぜる（のっぺり見えないように）
  const patch = 0.5 + 0.5 * Math.sin(x * 0.021 + Math.sin(z * 0.017) * 2) * Math.cos(z * 0.019 + x * 0.006);
  const meadow = mix(MEADOW_DEEP, MEADOW_SUN, patch);
  c = mix(c, mix(meadow, FLOWER_TINT, 0.25 * smooth(0.6, 0.9, patch)), 1 - smooth(60, 110, height));
  c = hillsGround(c, x, z, normalY);
  if (x < LAKE_EAST_LIMIT) c = lakeGround(c, x, z);
  if (z > FOREST_SOUTH_LIMIT) c = forestGround(c, x, z, height);
  c = mix(SEABED, c, smooth(-2, 0, height)); // 海の底
  c = mix(SAND, c, smooth(2, 7, height)); // 浜辺
  if (height > LAKE_LEVEL - 8 && height < LAKE_LEVEL + 2) {
    c = mix(SAND, c, smooth(LAKE_LEVEL - 2, LAKE_LEVEL + 3, height)); // 湖畔
  }
  c = mix(c, ROCK, Math.max(smooth(0.9, 0.7, normalY), smooth(170, 260, height) * 0.8));
  // 街道（土）と王都の石畳。急な斜面には敷かない
  const flat = smooth(0.8, 0.93, normalY);
  const road = (1 - smooth(ROAD.halfWidth * 0.6, ROAD.halfWidth, roadDistance(x, z))) * flat;
  c = mix(c, DIRT, road * 0.9);
  const city = 1 - smooth(CITY.pavedRatio - 0.06, CITY.pavedRatio, cityRatio(x, z));
  const brick = 0.5 + 0.5 * Math.sin(x * 0.9) * Math.sin(z * 0.9);
  c = mix(c, mix(COBBLE, COBBLE_DARK, brick * 0.6), city * flat);
  c = mix(c, SNOW, smooth(300, 340, height) * smooth(0.55, 0.85, normalY));
  // 霧の渓谷は高い所でも雪や白い岩にせず、苔むした緑と岩肌にする（高さによる雪・岩の色を塗り直す）
  if (x > GORGE_WEST_LIMIT && z > FOREST_SOUTH_LIMIT) c = gorgeGround(c, x, z, height, normalY);
  if (x < SANCT_EAST_LIMIT && z > SANCT_SOUTH_LIMIT) c = sanctuaryGround(c, x, z, height, normalY);
  return c;
}

/**
 * 風車の丘：草を少し黄色がかった色にし、畑の区画を作物の色で塗る（畝の筋も付ける）。
 * 丘らしさ（hillsWeight）が 0 の草原では何もしない
 */
function hillsGround(c: Rgb, x: number, z: number, normalY: number): Rgb {
  const w = hillsWeight(x, z);
  if (w <= 0) return c;
  c = mix(c, HILL_GRASS, 0.5 * w);
  const f = fieldAt(x, z);
  if (!f) return c;
  const rows = 0.9 + 0.1 * Math.sin(f.fv * 18);
  const crop = CROPS[f.cell.crop]!;
  const shade: Rgb = [crop[0] * rows, crop[1] * rows, crop[2] * rows];
  // 区画の縁はやわらかく、急な斜面には畑を作らない
  const edge = smooth(0, 0.06, Math.min(f.fu, 1 - f.fu, f.fv, 1 - f.fv));
  return mix(c, shade, 0.85 * edge * smooth(0.85, 0.95, normalY));
}

/**
 * 鏡の湖：湖のまわりは湿った濃い緑にし、湿地（湖の南と岸の帯）はさらに暗い緑に、ぬかるみの色をまだらに混ぜる。
 * 湖らしさ・湿地らしさが 0 の所では何もしない
 */
function lakeGround(c: Rgb, x: number, z: number): Rgb {
  const w = lakeWeight(x, z);
  if (w <= 0) return c;
  c = mix(c, DAMP, 0.45 * w);
  const m = marshWeight(x, z);
  if (m <= 0) return c;
  const puddle = 0.5 + 0.5 * Math.sin(x * 0.11 + Math.sin(z * 0.07) * 3) * Math.cos(z * 0.13 - x * 0.03);
  return mix(c, mix(MARSH, MUD, 0.75 * smooth(0.5, 0.8, puddle)), 0.8 * m);
}

/**
 * 古樹の森：木の多い所ほど濃い緑の林床にし、奥はさらに暗い苔の色にする（遠くからも森の広がりが分かるように）。
 * 木の多さ・奥らしさが 0 の所では何もしない
 */
function forestGround(c: Rgb, x: number, z: number, height: number): Rgb {
  // 森の村の広場は踏み固めた土
  c = mix(c, DIRT, 0.7 * (1 - smooth(10, 18, Math.hypot(x - FOREST_VILLAGE_X, z - FOREST_VILLAGE_Z))));
  const d = forestDensity(x, z, height);
  if (d <= 0) return c;
  c = mix(c, FOREST_FLOOR, 0.82 * d);
  return mix(c, FOREST_DEEP, 0.6 * forestDepth(x, z, height) * d);
}

/**
 * 霧の渓谷：草地は青みのある苔の緑に、急な所は苔むした岩の色にし、まだらに湿った色を混ぜる（切り立った岩壁・苔むした岩肌）。
 * 渓谷らしさが 0 の所では何もしない
 */
function gorgeGround(c: Rgb, x: number, z: number, height: number, normalY: number): Rgb {
  const w = gorgeWeight(x, z, height);
  if (w <= 0) return c;
  const wet = 0.5 + 0.5 * Math.sin(x * 0.09 + Math.sin(z * 0.05) * 2) * Math.cos(z * 0.07 - x * 0.03);
  c = mix(c, mix(GORGE_MOSS, GORGE_WET, wet * 0.7), 0.92 * w);
  return mix(c, GORGE_ROCK, w * smooth(0.93, 0.72, normalY) * 0.9);
}

/**
 * 守護獣の聖域：地面を光る苔の青緑にし（まだらに明るい所を混ぜる）、急な所は苔むした青灰色の岩にする。
 * 聖域らしさが 0 の所では何もしない（高さによる岩・雪の色を塗り直す）
 */
function sanctuaryGround(c: Rgb, x: number, z: number, height: number, normalY: number): Rgb {
  const w = sanctuaryWeight(x, z, height);
  if (w <= 0) return c;
  const glow = 0.5 + 0.5 * Math.sin(x * 0.13 + Math.sin(z * 0.08) * 2.5) * Math.cos(z * 0.11 - x * 0.04);
  c = mix(c, mix(SANCT_MOSS, SANCT_LIGHT, glow * 0.8), 0.9 * w);
  return mix(c, SANCT_ROCK, w * smooth(0.93, 0.72, normalY) * 0.85);
}
