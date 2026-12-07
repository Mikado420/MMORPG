import type { Scene } from "@babylonjs/core/scene";
import { ANCIENT_TREE_X, ANCIENT_TREE_Z, ROOT_ENTRANCE_X, ROOT_ENTRANCE_Z } from "@mmorpg/shared";
import { ROOT_GATE_COLORS as C } from "../root/rootConfig";
import type { Terrain } from "../terrain/terrain";
import type { TownLabel } from "../town/buildingMesh";
import { Parts, pick } from "../town/parts";

/**
 * 古樹の根元にある、根の迷宮の入口（見た目だけ。入れるかは server が決める）。
 * 太い根が左右から盛り上がってアーチになり、その下に黒い口が開く。まわりに光る茸と看板。
 * 入口は古樹の外側（森の村からの道のほう）を向く。名前を出す場所を返す
 */
export function createRootEntrance(scene: Scene, terrain: Terrain): TownLabel[] {
  const x = ROOT_ENTRANCE_X;
  const z = ROOT_ENTRANCE_Z;
  const ground = terrain.standHeight(x, z);
  // 前が +z の向きで組み立て、最後に古樹の外側へ向ける
  const facing = Math.atan2(x - ANCIENT_TREE_X, z - ANCIENT_TREE_Z);

  const p = new Parts(scene);
  // 左右から盛り上がる根（斜めの太い円柱を重ね、上で交わらせる）
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const m = p.cyl(pick(C.root, k + (s > 0 ? 1 : 0)), 0.8 - k * 0.1, 1.5 - k * 0.2, 6.5 - k, s * (2.6 + k * 0.9), 2.4 - k * 0.3, -0.5 - k * 0.8, 7);
      m.rotation.set(-0.15, 0, s * (0.42 + k * 0.12));
    }
  }
  // 上を渡る根と、根元の盛り土
  const top = p.cyl(C.root[0], 1.1, 1.3, 7.5, 0, 5.1, -0.4, 7);
  top.rotation.z = Math.PI / 2;
  for (const [mx, mz, d] of [
    [-3.8, -1.5, 3.4],
    [3.9, -1.2, 3.2],
    [0, -3.2, 5],
  ] as const) p.sphere(pick(C.root, Math.round(mx)), d, mx, 0.6, mz, 0.6);
  p.sphere(C.moss, 2.4, -1.6, 5.6, -0.6, 0.45);
  p.sphere(C.moss, 1.8, 2, 5.5, -0.3, 0.45);
  // 黒い口（奥が見えない暗がり）
  p.box(C.dark, 3.6, 4.2, 0.4, 0, 2.1, -1.2);
  // 看板
  p.box(C.root[1], 0.2, 1.6, 0.2, 4.8, 0.8, 1.6);
  p.box(C.sign, 1.8, 0.9, 0.12, 4.8, 1.7, 1.66);
  const mesh = p.build("rootEntrance");
  mesh.position.set(x, ground - 0.2, z);
  mesh.rotation.y = facing;
  mesh.freezeWorldMatrix();

  // 入口のまわりの光る茸（自分で光る）
  const g = new Parts(scene);
  for (const [mx, mz, d] of [
    [-2.6, 0.8, 0.5],
    [-3.1, 1.3, 0.35],
    [2.7, 0.6, 0.45],
    [3.3, 1.2, 0.32],
    [-1.2, 1.6, 0.3],
  ] as const) {
    g.cyl("#D8D0B8", 0.08, 0.1, d * 0.9, mx, d * 0.45, mz, 5);
    g.sphere(C.shroom, d, mx, d * 0.9, mz, 0.5);
  }
  const glow = g.build("rootEntranceShrooms", 0.85);
  glow.position.set(x, ground - 0.1, z);
  glow.rotation.y = facing;
  glow.freezeWorldMatrix();

  return [{ id: "cave-d3", name: "古樹の根の迷宮", x, z, y: ground + 7 }];
}
