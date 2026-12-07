import { FOREST_VILLAGE_X, FOREST_VILLAGE_Z, LAKE_LEVEL, hillsWeight, marshWeight } from "@mmorpg/shared";
import { CITY, ROAD } from "../decor/decorConfig";
import { cityRatio, roadDistance } from "../decor/layout";
import { fieldAt } from "../hills/fields";
import { smooth } from "./colors";

/**
 * 地面の模様の割合（それぞれ 0〜1。残りは草）。色（colors.ts）と同じ場所で決める。
 * dirt：土（街道・畑・砂浜・ぬかるみ・森の村の広場）、cobble：王都の石畳、rock：岩
 */
export function groundPattern(height: number, normalY: number, x: number, z: number): [number, number, number] {
  const flat = smooth(0.8, 0.93, normalY);
  let dirt = 0;
  // 街道
  dirt = Math.max(dirt, (1 - smooth(ROAD.halfWidth * 0.6, ROAD.halfWidth, roadDistance(x, z))) * flat);
  // 畑（丘の区画）
  if (hillsWeight(x, z) > 0) {
    const f = fieldAt(x, z);
    if (f) dirt = Math.max(dirt, smooth(0, 0.06, Math.min(f.fu, 1 - f.fu, f.fv, 1 - f.fv)) * smooth(0.85, 0.95, normalY) * 0.9);
  }
  // 砂浜・湖畔
  dirt = Math.max(dirt, 1 - smooth(2, 7, height));
  if (height > LAKE_LEVEL - 8 && height < LAKE_LEVEL + 2) dirt = Math.max(dirt, 1 - smooth(LAKE_LEVEL - 2, LAKE_LEVEL + 3, height));
  // 湿地のぬかるみ、森の村の広場
  if (x < -60) dirt = Math.max(dirt, marshWeight(x, z) * 0.6);
  if (z > -20) dirt = Math.max(dirt, 1 - smooth(10, 18, Math.hypot(x - FOREST_VILLAGE_X, z - FOREST_VILLAGE_Z)));
  // 王都の石畳
  const cobble = (1 - smooth(CITY.pavedRatio - 0.06, CITY.pavedRatio, cityRatio(x, z))) * flat;
  const rock = Math.max(smooth(0.9, 0.7, normalY), smooth(170, 260, height) * 0.8);
  const k = 1 - cobble;
  return [dirt * k, cobble, rock * k * (1 - dirt * 0.5)];
}
