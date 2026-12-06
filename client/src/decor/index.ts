import type { Scene } from "@babylonjs/core/scene";
import type { Terrain } from "../terrain/terrain";
import { createCity } from "./cityMesh";
import { decorQuality } from "./decorConfig";
import { createMeadowDecor } from "./meadowDecor";

/** 王都（城壁・城）と草原（木立・花畑）の飾りを置く。置く数は ?deco=0.5 のように減らせる（0 で草原の飾りなし） */
export function createDecor(scene: Scene, terrain: Terrain): void {
  createCity(scene, terrain);
  createMeadowDecor(scene, terrain, decorQuality());
}
