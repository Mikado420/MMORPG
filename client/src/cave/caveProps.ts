import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  CAVE_BOSS_EXIT_X,
  CAVE_BOSS_EXIT_Z,
  CAVE_CHEST_X,
  CAVE_CHEST_Z,
  CAVE_CORRIDORS,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_HALLS,
  distToSegment,
} from "@mmorpg/shared";
import { Parts } from "../town/parts";
import { CAVE_LOOK } from "./caveConfig";

/** 宝箱・帰り道の光を出し入れし、松明をゆらす */
export interface CaveProps {
  /** 族長を倒した（宝箱と帰り道の光を出す） */
  setCleared(cleared: boolean): void;
  /** 自分が宝箱を開けた（ふたを開ける） */
  setOpened(opened: boolean): void;
  update(dt: number): void;
}

/** 広間の壁ぎわで、後ろが壁（通路の口でない）の向きを、多くて count 個選ぶ */
function wallAngles(h: { x: number; z: number; r: number }, count: number, phase: number): number[] {
  const list: number[] = [];
  for (let i = 0; i < 12 && list.length < count; i++) {
    const a = phase + (i * Math.PI * 2 * 5) / 12;
    const x = h.x + Math.sin(a) * (h.r + 1);
    const z = h.z + Math.cos(a) * (h.r + 1);
    const opening =
      CAVE_CORRIDORS.some((c) => distToSegment(x, z, c.ax, c.az, c.bx, c.bz) < c.halfWidth + 1.5) ||
      CAVE_HALLS.some((o) => o !== h && Math.hypot(x - o.x, z - o.z) < o.r + 1);
    if (!opening) list.push(a);
  }
  return list;
}

/** 光る柱（出口の外の光）。下に光の輪を置く */
function createExitLight(scene: Scene, name: string, x: number, z: number): Mesh {
  const mat = new StandardMaterial(`${name}Mat`, scene);
  mat.emissiveColor = Color3.FromHexString(CAVE_LOOK.exitLight);
  mat.diffuseColor = Color3.Black();
  mat.disableLighting = true;
  // 足し合わせて描く（暗い洞窟の中で光って見える。後ろが透けて見える）
  mat.alpha = 0.45;
  mat.alphaMode = Constants.ALPHA_ADD;
  // 霧で灰色にならないように（光なので霧の中でも明るく見せる）
  mat.fogEnabled = false;
  const root = new Mesh(name, scene);
  const beam = CreateCylinder(`${name}Beam`, { height: 3, diameterTop: 1.6, diameterBottom: 2.4, tessellation: 16 }, scene);
  // 低めにする（後ろから見下ろすカメラとキャラの間に入って、視界をふさがないように）
  beam.position.y = 1.5;
  const ring = CreateTorus(`${name}Ring`, { diameter: 2.6, thickness: 0.18, tessellation: 24 }, scene);
  ring.position.y = 0.05;
  for (const m of [beam, ring]) {
    m.material = mat;
    m.parent = root;
    m.isPickable = false;
  }
  root.position.set(x, 0, z);
  return root;
}

/**
 * 洞窟の小物：松明（火は自分で光る）、光る石、出口の光、最奥の宝箱と帰り道の光。
 * quality（?deco=）で光る石を減らせる
 */
export function createCaveProps(scene: Scene, quality: number): CaveProps {
  const posts = new Parts(scene);
  const flames = new Parts(scene);
  const crystals = new Parts(scene);
  CAVE_HALLS.forEach((h, i) => {
    for (const a of wallAngles(h, 3, i * 0.7)) {
      const x = h.x + Math.sin(a) * (h.r - 0.3);
      const z = h.z + Math.cos(a) * (h.r - 0.3);
      posts.cyl(CAVE_LOOK.wood, 0.16, 0.22, 2.2, x, 1.1, z, 6);
      flames.sphere(CAVE_LOOK.flame, 0.55, x, 2.45, z, 1.4);
    }
    const n = Math.round(3 * Math.min(1, quality));
    for (const a of wallAngles(h, n, i * 0.7 + 0.9)) {
      // 壁の岩より手前（床の端）に置く
      const x = h.x + Math.sin(a) * (h.r - 0.4);
      const z = h.z + Math.cos(a) * (h.r - 0.4);
      for (let k = 0; k < 3; k++) {
        const c = crystals.cyl(CAVE_LOOK.crystal[(i + k) % 2]!, 0, 0.35 + k * 0.1, 1.1 + k * 0.4, x + (k - 1) * 0.35, 0.5 + k * 0.2, z, 5);
        c.rotation.z = (k - 1) * 0.35;
      }
    }
  });
  const postMesh = posts.build("caveTorchPosts");
  postMesh.freezeWorldMatrix();
  const flameMesh = flames.build("caveTorchFlames", 0.95);
  crystals.build("caveCrystals", 0.6).freezeWorldMatrix();

  createExitLight(scene, "caveExit", CAVE_EXIT_X, CAVE_EXIT_Z);
  const bossExit = createExitLight(scene, "caveBossExit", CAVE_BOSS_EXIT_X, CAVE_BOSS_EXIT_Z);
  bossExit.setEnabled(false);

  // 宝箱（箱と、後ろの辺を軸に開くふた）
  const box = new Parts(scene);
  box.box(CAVE_LOOK.chestWood, 1.4, 0.8, 0.9, 0, 0.4, 0);
  for (const s of [-1, 1]) box.box(CAVE_LOOK.chestGold, 0.12, 0.84, 0.94, s * 0.5, 0.42, 0);
  box.box(CAVE_LOOK.chestGold, 0.24, 0.3, 0.1, 0, 0.6, 0.47);
  const chest = box.build("caveChest", 0.1);
  chest.position.set(CAVE_CHEST_X, 0, CAVE_CHEST_Z);
  chest.rotation.y = Math.PI;
  const lidParts = new Parts(scene);
  lidParts.box(CAVE_LOOK.chestWood, 1.4, 0.35, 0.9, 0, 0.17, 0.45);
  lidParts.box(CAVE_LOOK.chestGold, 1.44, 0.1, 0.94, 0, 0.3, 0.45);
  const lid = lidParts.build("caveChestLid", 0.1);
  lid.parent = chest;
  lid.position.set(0, 0.8, -0.45);
  chest.setEnabled(false);

  let t = 0;
  return {
    setCleared(cleared) {
      chest.setEnabled(cleared);
      bossExit.setEnabled(cleared);
    },
    setOpened(opened) {
      lid.rotation.x = opened ? -1.9 : 0;
    },
    update(dt) {
      t += dt;
      // 松明の火のゆらぎ（全部まとめて少しだけ伸び縮みさせる）
      flameMesh.scaling.y = 1 + Math.sin(t * 13) * 0.04 + Math.sin(t * 7.3) * 0.03;
      flameMesh.position.y = (1 - flameMesh.scaling.y) * 2.45;
    },
  };
}
