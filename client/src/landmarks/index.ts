import type { Scene } from "@babylonjs/core/scene";
import type { Terrain } from "../terrain/terrain";
import { LandmarkBatch } from "./landmarkKit";
import { addAncientTree, addCrystals, addFloatingRocks, addWaterfall } from "./natureLandmarks";
import { addDragonBones, addLakeRuins, addSeaRocks, addStoneRing } from "./ruinLandmarks";

/**
 * 遠くから見える目印（古樹・大滝と虹・浮遊岩・水晶・古竜の骨・環状列石・湖の遺跡・沈んだ柱・岩柱とアーチ）。
 * 簡易な形を2つのメッシュにまとめ、霧に隠れないようにして常に表示する（描く回数は2回。スマホでも軽い）
 */
export function createLandmarks(scene: Scene, terrain: Terrain): (night: number) => void {
  const batch = new LandmarkBatch(scene, terrain);
  addAncientTree(batch);
  addWaterfall(batch);
  addFloatingRocks(batch);
  addCrystals(batch);
  addDragonBones(batch);
  addStoneRing(batch);
  addLakeRuins(batch);
  addSeaRocks(batch);
  batch.build("landmarks");
  return (night) => batch.setNight(night);
}
