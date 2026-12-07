import type { Scene } from "@babylonjs/core/scene";
import { gorgeWeight, groundHeight } from "@mmorpg/shared";
import { LakeMist, type MistOptions } from "../lake/mist";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { GORGE_MIST, GORGE_SCENERY as S } from "./gorgeConfig";
import { GorgeRocks } from "./gorgeRocks";
import { createGorgeSights } from "./gorgeSights";
import { WaterfallSound } from "./waterfallSound";

/** 霧の渓谷の景色（苔むした岩・岩壁・漂う霧・展望台・見張り台）と大滝の音。地面の色は terrain/colors.ts、空・霧の濃さは hills/ambience.ts */
export interface Gorge {
  labels: TownLabel[];
  update(dt: number, x: number, z: number): void;
}

/** quality（?deco=）で岩・霧の数と描く半径を減らせる（0 なら岩と霧を置かない。見どころは置く） */
export function createGorge(scene: Scene, terrain: Terrain, quality: number): Gorge {
  const labels = createGorgeSights(scene, terrain);
  const sound = new WaterfallSound();
  const heightAt = (x: number, z: number) => groundHeight(terrain.heights, x, z);
  if (quality <= 0) {
    return { labels, update: (_dt, x, z) => sound.update(x, z, heightAt(x, z)) };
  }
  const rocks = new GorgeRocks(scene, terrain, quality);
  const mistOpts: MistOptions = {
    name: "gorgeMist",
    look: GORGE_MIST,
    weightAt: (x, z) => gorgeWeight(x, z, heightAt(x, z)),
    floor: 0,
  };
  const mist = new LakeMist(scene, terrain, quality, mistOpts);
  const radius = S.viewRadius * (0.6 + 0.4 * Math.min(1, quality));
  let lastX = Infinity;
  let lastZ = Infinity;
  return {
    labels,
    update(dt, x, z) {
      const h = heightAt(x, z);
      sound.update(x, z, h);
      // 霧の板は、渓谷の中にいるときだけ動かす（全体の濃さは、その場所の渓谷らしさ）
      mist.update(dt, gorgeWeight(x, z, h) > 0.02 ? 1 : 0, x, z);
      if (Math.hypot(x - lastX, z - lastZ) < S.rebuildMove) return;
      lastX = x;
      lastZ = z;
      rocks.show(x, z, radius);
    },
  };
}
