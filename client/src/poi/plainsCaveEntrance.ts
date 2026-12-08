import type { Scene } from "@babylonjs/core/scene";
import { DUNGEON_ENTRANCES } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { Parts } from "../town/parts";

const C = { rock: ["#8A867A", "#7A766C", "#6E6A60"], grass: "#5E8A48", dark: "#0B0907", wood: "#6A4A2A", flame: "#FFB040" } as const;

/**
 * 草原の小さな洞穴の入口（見た目だけ。入れるかは server が決める）。
 * 草に覆われた小さな岩のこぶに黒い口が開き、片わきに松明が立つ。入口は南（王都のほう）を向く。名前を出す場所を返す
 */
export function createPlainsCaveEntrance(scene: Scene, terrain: Terrain): TownLabel[] {
  const { x, z } = DUNGEON_ENTRANCES.d5;
  const ground = terrain.standHeight(x, z);
  const p = new Parts(scene);
  // 後ろの岩のこぶ（上に草）
  const mound: Array<[number, number, number, number, number]> = [
    [0, 1.4, -4, 9, 0.7],
    [-4, 0.9, -2.5, 6, 0.65],
    [4, 1, -2.8, 6.5, 0.65],
    [0, 3, -5.5, 6.5, 0.6],
  ];
  mound.forEach(([mx, my, mz, d, sy], i) => p.sphere(i === 3 ? C.grass : C.rock[i % 3]!, d, mx, my, mz, sy));
  p.sphere(C.grass, 5, -2, 2.4, -3.5, 0.5);
  // 入口の枠と暗がり
  for (const s of [-1, 1]) p.box(C.rock[1]!, 1.1, 3, 1.1, s * 1.9, 1.4, 0.4, s * 0.1);
  p.box(C.rock[0]!, 5, 0.9, 1.4, 0, 3.1, 0.3);
  p.box(C.dark, 2.8, 2.8, 0.3, 0, 1.3, 0.2);
  p.cyl(C.wood, 0.14, 0.2, 2, -3.3, 1, 1.4, 6);
  const mesh = p.build("plainsCaveEntrance");
  mesh.position.set(x, ground - 0.2, z + 3);
  mesh.rotation.y = Math.PI;
  mesh.freezeWorldMatrix();
  const f = new Parts(scene);
  f.sphere(C.flame, 0.5, -3.3, 2.1, 1.4, 1.4);
  const flame = f.build("plainsCaveTorch", 0.9);
  flame.position.set(x, ground - 0.2, z + 3);
  flame.rotation.y = Math.PI;
  flame.freezeWorldMatrix();
  return [{ id: "cave-d5", name: DUNGEON_ENTRANCES.d5.name, x, z: z + 1, y: ground + 4.5 }];
}
