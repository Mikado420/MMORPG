import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { WINDMILLS, pickByQuality } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import { Parts } from "../town/parts";
import { HILLS_COLORS as C, WINDMILL_SPIN } from "./hillsConfig";

/** 塔の高さ（m）と、羽根の軸の高さ・塔の中心から前への出っぱり */
const TOWER_H = 10;
const HUB_Y = 11.2;
const HUB_Z = 2.2;
/** 羽根の長さ（m） */
const SAIL_LEN = 7;

/** 石の塔と、とんがり屋根。足元が y=0、羽根の側が +z */
function buildTower(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.cyl(C.millBase, 5.4, 5.8, 1.2, 0, 0.6, 0, 10);
  p.cyl(C.millTower, 3.4, 5, TOWER_H, 0, TOWER_H / 2, 0, 10);
  p.cyl(C.millRoof, 0, 4.4, 3.4, 0, TOWER_H + 1.7, 0, 10);
  p.box(C.millDoor, 1.4, 2.4, 0.4, 0, 1.4, 2.4);
  p.box(C.millDoor, 0.9, 0.9, 0.3, 0, 6.5, 1.95);
  p.cyl(C.sailFrame, 0.5, 0.5, 1.6, 0, HUB_Y, HUB_Z - 0.6, 8).rotation.x = Math.PI / 2;
  return p.build("windmillTower");
}

/** 4枚の羽根（木の枠と白い帆）。軸が原点で、xy の面で回る */
function buildSails(scene: Scene): Mesh {
  const p = new Parts(scene);
  p.sphere(C.sailFrame, 0.9, 0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const cx = Math.sin(a) * (SAIL_LEN / 2 + 0.3);
    const cy = Math.cos(a) * (SAIL_LEN / 2 + 0.3);
    p.box(C.sailFrame, 0.22, SAIL_LEN, 0.18, cx, cy, 0, 0, -a);
    // 帆は枠の片側に寄せる（風を受ける形）
    const ox = Math.cos(a) * 0.65;
    const oy = -Math.sin(a) * 0.65;
    p.box(C.sail, 1.1, SAIL_LEN * 0.78, 0.06, cx * 1.08 + ox, cy * 1.08 + oy, 0.05, 0, -a);
  }
  return p.build("windmillSails");
}

/**
 * 風車の丘の風車を置く（見た目だけ）。羽根は update で回す。
 * quality で数を減らせる（priority 0 は必ず置く）
 */
export class Windmills {
  private sails: InstancedMesh[] = [];

  constructor(scene: Scene, terrain: Terrain, quality: number) {
    // 元の形は見せず、インスタンスで置く（描く回数を減らすため）
    const tower = buildTower(scene);
    const sails = buildSails(scene);
    tower.isVisible = false;
    sails.isVisible = false;
    const list = pickByQuality(WINDMILLS, quality);
    list.forEach((w, i) => {
      // 羽根はみな西の風を受ける向き（少しずつずらす）
      const yaw = -Math.PI / 2 + 0.25 * Math.sin(i * 2.3);
      const ground = terrain.standHeight(w.x, w.z) - 0.3;
      const root = new TransformNode(`windmill-${i}`, scene);
      root.position.set(w.x, ground, w.z);
      root.rotation.y = yaw;
      root.computeWorldMatrix(true);
      const t = tower.createInstance(`windmillTower-${i}`);
      t.parent = root;
      t.freezeWorldMatrix();
      const s = sails.createInstance(`windmillSails-${i}`);
      s.parent = root;
      s.position.set(0, HUB_Y, HUB_Z);
      s.rotation.z = i * 0.7;
      this.sails.push(s);
    });
    if (list.length === 0) {
      tower.dispose();
      sails.dispose();
    }
  }

  /** 毎フレーム呼ぶ。羽根を回す */
  update(dt: number): void {
    for (const s of this.sails) s.rotation.z += WINDMILL_SPIN * dt;
  }
}
