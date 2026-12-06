import type { Scene } from "@babylonjs/core/scene";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { createFieldDecor } from "./fieldDecor";
import { createVillage } from "./villageMesh";
import { Windmills } from "./windmills";

/**
 * 風車の丘（畑の麦・石垣・風車）と農村を置く。地面の畑の色は terrain/colors.ts で塗る。
 * quality（?deco=）で置く数を減らせる。名前を出す場所と、毎フレーム動かす風車を返す
 */
export function createHills(scene: Scene, terrain: Terrain, quality: number): { labels: TownLabel[]; windmills: Windmills } {
  createFieldDecor(scene, terrain, quality);
  const labels = createVillage(scene, terrain, quality);
  return { labels, windmills: new Windmills(scene, terrain, quality) };
}
