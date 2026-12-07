import type { Scene } from "@babylonjs/core/scene";
import { groundHeight, sanctuaryWeight } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import { BarrierGuard } from "./barrierGuard";
import { BarrierMesh } from "./barrierMesh";
import { SANCTUARY_SCENERY } from "./sanctuaryConfig";
import { SanctuaryScenery } from "./sanctuaryScenery";

/** 守護獣の聖域：結界の光の壁と、聖域の景色（浮遊岩・光る苔・光の粒）。地面の色は terrain/colors.ts、空・霧は hills/ambience.ts */
export interface Sanctuary {
  /** 結界の通れる・通れないの知らせと、歩く判定の切り替え */
  guard: BarrierGuard;
  update(dt: number, x: number, z: number): void;
}

/** quality（?deco=）で岩・苔・光の粒の数を減らせる（0 なら景色は置かない。結界は置く） */
export function createSanctuary(scene: Scene, terrain: Terrain, quality: number): Sanctuary {
  const barrier = new BarrierMesh(scene, terrain);
  const guard = new BarrierGuard(terrain, barrier);
  const scenery = quality > 0 ? new SanctuaryScenery(scene, terrain, quality) : null;
  let lastX = Infinity;
  let lastZ = Infinity;
  return {
    guard,
    update(dt, x, z) {
      guard.update(x, z);
      barrier.update(dt);
      if (!scenery) return;
      scenery.update(dt, x, z, sanctuaryWeight(x, z, groundHeight(terrain.heights, x, z)));
      if (Math.hypot(x - lastX, z - lastZ) < SANCTUARY_SCENERY.rebuildMove) return;
      lastX = x;
      lastZ = z;
      scenery.show(x, z);
    },
  };
}
