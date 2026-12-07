import type { Scene } from "@babylonjs/core/scene";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { createLakeVillage } from "./lakeVillage";
import { LakeMist } from "./mist";
import { createReeds } from "./reeds";

/**
 * 鏡の湖のまわり（葦の湿地・朝霧・桟橋）と湖畔の村を置く。湿った地面の色は terrain/colors.ts で塗る。
 * quality（?deco=）で置く数を減らせる。名前を出す場所と、毎フレーム動かす朝霧を返す
 */
export function createLake(scene: Scene, terrain: Terrain, quality: number): { labels: TownLabel[]; mist: LakeMist } {
  createReeds(scene, terrain, quality);
  const labels = createLakeVillage(scene, terrain, quality);
  return { labels, mist: new LakeMist(scene, terrain, quality) };
}
