import type { Scene } from "@babylonjs/core/scene";
import { CAVE_ENTRANCE_X, CAVE_ENTRANCE_Z } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { Parts } from "../town/parts";

/** 洞窟の入口の色 */
const C = {
  rock: ["#7C7468", "#6A6258", "#8A8276", "#5E574E"],
  dark: "#0B0907",
  wood: "#6A4A2A",
  flame: "#FFB040",
  sign: "#9A7A50",
} as const;

/**
 * 風車の丘の岩場にある、ゴブリンの洞窟の入口（見た目だけ。入れるかは server が決める）。
 * 岩山に黒い口が開き、両わきに松明が立つ。入口は南（丘の道のほう）を向く。名前を出す場所を返す
 */
export function createCaveEntrance(scene: Scene, terrain: Terrain): TownLabel[] {
  const x = CAVE_ENTRANCE_X;
  const z = CAVE_ENTRANCE_Z;
  const ground = terrain.standHeight(x, z);

  // 前が +z の向きで組み立て、最後に南（-z）へ向ける
  const p = new Parts(scene);
  // 後ろの岩山（いくつもの岩を重ねる）
  const mound: Array<[number, number, number, number, number]> = [
    [0, 2.2, -6, 13, 0.75],
    [-6, 1.2, -4, 9, 0.7],
    [6.5, 1.4, -4.5, 9.5, 0.7],
    [-3, 4.5, -7, 8, 0.8],
    [3.5, 4.8, -7.5, 8, 0.75],
    [0, 6.5, -9, 9, 0.7],
    [-9, 0.6, -1, 5, 0.7],
    [9, 0.6, -1.5, 5.5, 0.7],
  ];
  mound.forEach(([mx, my, mz, d, sy], i) => p.sphere(C.rock[i % C.rock.length]!, d, mx, my, mz, sy));
  // 入口の柱と、上に渡した岩
  for (const s of [-1, 1]) p.box(C.rock[1]!, 1.6, 4.6, 1.6, s * 2.7, 2.1, 0.4, s * 0.15);
  p.box(C.rock[2]!, 7, 1.4, 1.8, 0, 4.6, 0.3, 0, 0.05);
  // 黒い口（奥が見えない暗がり）
  p.box(C.dark, 4, 4, 0.4, 0, 1.9, 0.2);
  // 松明の柱と看板
  for (const s of [-1, 1]) p.cyl(C.wood, 0.18, 0.24, 2.4, s * 4, 1.2, 1.6, 6);
  p.box(C.wood, 0.2, 1.6, 0.2, 6, 0.8, 2.6);
  p.box(C.sign, 1.8, 0.9, 0.12, 6, 1.7, 2.66);
  const mesh = p.build("caveEntrance");
  mesh.position.set(x, ground - 0.3, z);
  mesh.rotation.y = Math.PI;
  mesh.freezeWorldMatrix();

  // 松明の火（自分で光る）
  const f = new Parts(scene);
  for (const s of [-1, 1]) f.sphere(C.flame, 0.6, s * 4, 2.6, 1.6, 1.4);
  const flames = f.build("caveTorches", 0.9);
  flames.position.set(x, ground - 0.3, z);
  flames.rotation.y = Math.PI;
  flames.freezeWorldMatrix();

  return [{ id: "cave-d1", name: "ゴブリンの洞窟", x, z: z + 1, y: ground + 5.5 }];
}
