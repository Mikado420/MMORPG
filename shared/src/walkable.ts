// 入れない場所の判定（client の予測と server で同じ式を使う）

import { inCapitalObstacle } from "./capitalCollision.js";
import { MAX_WALK_SLOPE_DEG, WORLD_HALF_SIZE } from "./constants.js";
import { onSuspensionBridge } from "./gorge.js";
import { inTowerCore, towerStepOk } from "./plainsSites.js";
import { isDeepWater } from "./rivers.js";
import { groundHeight, waterLevel } from "./terrain.js";

/** 斜面の角度を求めるとき、前後左右にずらして高さを見る距離（m） */
const SLOPE_SAMPLE_M = 1;

/** その場所の斜面の角度（度）。0 が平ら、90 が垂直 */
export function slopeAngleDeg(data: Float32Array, x: number, z: number): number {
  const e = SLOPE_SAMPLE_M;
  const gx = (groundHeight(data, x + e, z) - groundHeight(data, x - e, z)) / (2 * e);
  const gz = (groundHeight(data, x, z + e) - groundHeight(data, x, z - e)) / (2 * e);
  return (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI;
}

/**
 * その場所に立てるか。次の場所には入れない：
 * - 大陸の外
 * - 海・湖（地面が水面より低い所。水面は waterLevel と同じ）
 * - 急な斜面（MAX_WALK_SLOPE_DEG より急）
 * - 川の深い所（湖や海に近い下流。浅い所は歩いて渡れる）
 * - 王都の建物・露店・城・城壁の中
 * - 崩れた見張り塔の胴の中（外側の坂は歩ける）
 * ただし、霧の渓谷の吊り橋の上は（谷の上でも）入れる
 */
export function isWalkable(data: Float32Array, x: number, z: number, fromX?: number, fromZ?: number): boolean {
  if (!(Math.abs(x) <= WORLD_HALF_SIZE && Math.abs(z) <= WORLD_HALF_SIZE)) return false;
  if (onSuspensionBridge(x, z)) return true;
  if (groundHeight(data, x, z) < waterLevel(x, z)) return false;
  if (isDeepWater(x, z)) return false;
  if (inCapitalObstacle(x, z)) return false;
  if (inTowerCore(x, z)) return false;
  if (fromX !== undefined && fromZ !== undefined && !towerStepOk(x, z, fromX, fromZ)) return false;
  return slopeAngleDeg(data, x, z) <= MAX_WALK_SLOPE_DEG;
}
