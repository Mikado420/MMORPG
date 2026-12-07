import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Scene } from "@babylonjs/core/scene";
import { BARRIER } from "@mmorpg/shared";
import { fxMaterial } from "../forest/sporeCloudFx";
import type { Terrain } from "../terrain/terrain";
import { BARRIER_LOOK as L } from "./sanctuaryConfig";

/**
 * 結界の見た目：切り通しをふさぐ、青白く揺らぐ光の壁と、縁に並ぶ光の柱。
 * 通れる人（中ボス3体の記録がある人）には消える。通れるかどうかは server が決める（見た目だけ）
 */
export class BarrierMesh {
  private root: Mesh;
  private mat: StandardMaterial;
  private t = 0;

  constructor(scene: Scene, terrain: Terrain) {
    // 地面にもぐらないよう、足元の高さは切り通しの真ん中の高さ
    const y = terrain.standHeight(BARRIER.x, BARRIER.z);
    const r = BARRIER.radius - 0.2;
    this.mat = fxMaterial(scene, "barrierMat", L.color, true, L.alpha);
    const wall = CreateCylinder("barrierWall", { height: L.height + L.sink, diameter: r * 2, tessellation: L.tessellation, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, scene);
    wall.material = this.mat;
    wall.position.set(0, (L.height - L.sink) / 2, 0);
    const posts = fxMaterial(scene, "barrierPostMat", L.postColor, true, 0.5);
    const parts: Mesh[] = [wall];
    for (let i = 0; i < L.posts; i++) {
      // 光の柱は、東側（古樹のほう）の半円に並べる
      const a = -Math.PI / 2 + (Math.PI * i) / (L.posts - 1);
      const post = CreateBox(`barrierPost${i}`, { width: 0.6, height: L.height + L.sink, depth: 0.6 }, scene);
      post.material = posts;
      post.position.set(Math.cos(a) * r, (L.height - L.sink) / 2, Math.sin(a) * r);
      parts.push(post);
    }
    this.root = new Mesh("barrier", scene);
    for (const p of parts) {
      p.parent = this.root;
      p.isPickable = false;
    }
    this.root.position.set(BARRIER.x, y, BARRIER.z);
    this.root.isPickable = false;
  }

  /** 通れないあいだだけ見せる */
  setClosed(closed: boolean): void {
    this.root.setEnabled(closed);
  }

  /** 毎フレーム呼ぶ：光の壁がゆらゆら揺れる */
  update(dt: number): void {
    if (!this.root.isEnabled()) return;
    this.t += dt;
    this.mat.alpha = L.alpha + Math.sin(this.t * L.shimmerSpeed) * L.shimmer;
  }
}
