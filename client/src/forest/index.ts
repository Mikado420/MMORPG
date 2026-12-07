import type { Scene } from "@babylonjs/core/scene";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { forestDensity, groundHeight } from "@mmorpg/shared";
import { FOREST_SCENERY as S } from "./forestConfig";
import { ForestLights } from "./forestLights";
import { ForestTrees } from "./forestTrees";
import { createForestVillage } from "./forestVillage";

/** 古樹の森（木・光る茸・木漏れ日）と森の村。毎フレーム、プレイヤーのまわりだけを描き直す */
export interface Forest {
  labels: TownLabel[];
  update(x: number, z: number): void;
}

/**
 * 古樹の森と森の村を置く。森の地面の色は terrain/colors.ts、空・霧・光は hills/ambience.ts で混ぜる。
 * quality（?deco=）で木の数と描く半径を減らせる（0 なら木を置かない）
 */
export function createForest(scene: Scene, terrain: Terrain, quality: number): Forest {
  const labels = createForestVillage(scene, terrain, quality);
  if (quality <= 0) return { labels, update: () => {} };
  const trees = new ForestTrees(scene, terrain, quality);
  const lights = new ForestLights(scene, terrain, quality);
  // スマホ（quality 0.5）では描く半径を狭くする
  const radius = S.viewRadius * (0.6 + 0.4 * Math.min(1, quality));
  let lastX = Infinity;
  let lastZ = Infinity;
  let clipX = Infinity;
  let clipZ = Infinity;
  let clip = S.nearClipDefault;
  return {
    labels,
    update(x, z) {
      if (Math.hypot(x - clipX, z - clipZ) >= S.nearClipMove) {
        clipX = x;
        clipZ = z;
        // 森が濃いほど、カメラの近くを広く描かない（森の縁ではふつうに戻す）
        const d = forestDensity(x, z, groundHeight(terrain.heights, x, z));
        const t = Math.min(1, Math.max(0, (d - 0.05) / 0.35));
        clip = S.nearClipDefault + (S.nearClip - S.nearClipDefault) * t;
      }
      const camera = scene.activeCamera;
      if (camera) {
        // 坂でカメラがキャラに近づいたときは、キャラまで消さないよう狭める
        const p = camera.globalPosition;
        const toPlayer = Math.hypot(p.x - x, p.y - terrain.standHeight(x, z), p.z - z);
        camera.minZ = Math.max(S.nearClipDefault, Math.min(clip, toPlayer - S.nearClipKeep));
      }
      if (Math.hypot(x - lastX, z - lastZ) < S.rebuildMove) return;
      lastX = x;
      lastZ = z;
      trees.show(x, z, radius);
      lights.show(x, z, radius * 0.7);
    },
  };
}
