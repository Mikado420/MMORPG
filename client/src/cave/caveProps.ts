import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { distToSegment, type DungeonLayout, type DungeonMap } from "@mmorpg/shared";
import { Parts } from "../town/parts";
import type { DungeonLook } from "./caveConfig";

/** 宝箱・帰り道の光を出し入れし、松明をゆらす */
export interface CaveProps {
  /** ゴブリンロードを倒した（宝箱と帰り道の光を出す） */
  setCleared(cleared: boolean): void;
  /** 自分が宝箱を開けた（ふたを開ける） */
  setOpened(opened: boolean): void;
  update(dt: number): void;
}

/** 広間の壁ぎわで、後ろが壁（通路の口でない）の向きを、多くて count 個選ぶ */
function wallAngles(map: DungeonMap, h: { x: number; z: number; r: number }, count: number, phase: number): number[] {
  const list: number[] = [];
  for (let i = 0; i < 12 && list.length < count; i++) {
    const a = phase + (i * Math.PI * 2 * 5) / 12;
    const x = h.x + Math.sin(a) * (h.r + 1);
    const z = h.z + Math.cos(a) * (h.r + 1);
    const opening =
      map.corridors.some((c) => distToSegment(x, z, c.ax, c.az, c.bx, c.bz) < c.halfWidth + 1.5) ||
      map.halls.some((o) => o !== h && Math.hypot(x - o.x, z - o.z) < o.r + 1);
    if (!opening) list.push(a);
  }
  return list;
}

/** 光る柱（出口の外の光）。下に光の輪を置く */
function createExitLight(scene: Scene, name: string, x: number, z: number, color: string): Mesh {
  const mat = new StandardMaterial(`${name}Mat`, scene);
  mat.emissiveColor = Color3.FromHexString(color);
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
 * ダンジョンの小物：松明（火は自分で光る）、光る石、出口の光、最奥の宝箱と帰り道の光。
 * 置く場所は地図、色はダンジョンごと。quality（?deco=）で光る石を減らせる
 */
export function createCaveProps(scene: Scene, quality: number, layout: DungeonLayout, look: DungeonLook): CaveProps {
  const map = layout.map;
  const posts = new Parts(scene);
  const flames = new Parts(scene);
  const crystals = new Parts(scene);
  map.halls.forEach((h, i) => {
    for (const a of wallAngles(map, h, 3, i * 0.7)) {
      const x = h.x + Math.sin(a) * (h.r - 0.3);
      const z = h.z + Math.cos(a) * (h.r - 0.3);
      posts.cyl(look.wood, 0.16, 0.22, 2.2, x, 1.1, z, 6);
      flames.sphere(look.flame, 0.55, x, 2.45, z, 1.4);
    }
    const n = Math.round(3 * Math.min(1, quality));
    for (const a of wallAngles(map, h, n, i * 0.7 + 0.9)) {
      // 壁の岩より手前（床の端）に置く
      const x = h.x + Math.sin(a) * (h.r - 0.4);
      const z = h.z + Math.cos(a) * (h.r - 0.4);
      for (let k = 0; k < 3; k++) {
        const c = crystals.cyl(look.crystal[(i + k) % 2]!, 0, 0.35 + k * 0.1, 1.1 + k * 0.4, x + (k - 1) * 0.35, 0.5 + k * 0.2, z, 5);
        c.rotation.z = (k - 1) * 0.35;
      }
    }
  });
  const postMesh = posts.build("caveTorchPosts");
  postMesh.freezeWorldMatrix();
  const flameMesh = flames.build("caveTorchFlames", 0.95);
  crystals.build("caveCrystals", 0.6).freezeWorldMatrix();

  createExitLight(scene, "caveExit", layout.exit.x, layout.exit.z, look.exitLight);
  const bossExit = createExitLight(scene, "caveBossExit", layout.bossExit.x, layout.bossExit.z, look.exitLight);
  bossExit.setEnabled(false);

  // 宝箱（箱と、後ろの辺を軸に開くふた）
  const box = new Parts(scene);
  box.box(look.chestWood, 1.4, 0.8, 0.9, 0, 0.4, 0);
  for (const s of [-1, 1]) box.box(look.chestGold, 0.12, 0.84, 0.94, s * 0.5, 0.42, 0);
  box.box(look.chestGold, 0.24, 0.3, 0.1, 0, 0.6, 0.47);
  const chest = box.build("caveChest", 0.1);
  chest.position.set(layout.chest.x, 0, layout.chest.z);
  chest.rotation.y = Math.PI;
  const lidParts = new Parts(scene);
  lidParts.box(look.chestWood, 1.4, 0.35, 0.9, 0, 0.17, 0.45);
  lidParts.box(look.chestGold, 1.44, 0.1, 0.94, 0, 0.3, 0.45);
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
