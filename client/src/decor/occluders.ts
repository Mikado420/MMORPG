import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { OCCLUDE } from "../sceneConfig";
import type { Placement } from "./thin";

interface Entry {
  mesh: Mesh;
  index: number;
  x: number;
  z: number;
  radius: number;
  /** 上の端の高さ（世界、m） */
  top: number;
  hidden: boolean;
  home: Matrix;
}

const ZERO = Matrix.Zero();

/**
 * 細いもの（街灯の柱・旗の柱・街路樹）が、カメラとキャラの間に入ったら、そのものだけを消す（透ける代わり）。
 * 元の形は thin instance なので、1つぶんの行列をゼロにして、離れたら元に戻す。
 * 置くときは placeAll の updatable を true にすること
 */
export class Occluders {
  private list: Entry[] = [];

  /** placeAll で置いた mesh の index 番目（置いた並びの番号）を登録する。radius は調べる太さ（m）、height は高さ（m） */
  add(mesh: Mesh, index: number, p: Placement, radius: number, height: number): void {
    const home = Matrix.Compose(new Vector3(p.sx, p.sy, p.sz), Quaternion.RotationYawPitchRoll(p.yaw, p.pitch ?? 0, 0), new Vector3(p.x, p.y, p.z));
    this.list.push({ mesh, index, x: p.x, z: p.z, radius, top: p.y + height, hidden: false, home });
  }

  /** キャラ（p）からカメラ（c）への線をさえぎるものを消し、さえぎらなくなったものを戻す */
  update(px: number, py: number, pz: number, cx: number, cy: number, cz: number): void {
    const vx = cx - px;
    const vz = cz - pz;
    const len2 = vx * vx + vz * vz;
    for (const e of this.list) {
      let block = false;
      // 遠いものは調べない（キャラのまわりだけ）
      if (Math.abs(e.x - px) < OCCLUDE.range && Math.abs(e.z - pz) < OCCLUDE.range && len2 > 0.01) {
        const t = ((e.x - px) * vx + (e.z - pz) * vz) / len2;
        if (t > OCCLUDE.nearT && t < 1 + OCCLUDE.farT) {
          const dist = Math.hypot(e.x - (px + t * vx), e.z - (pz + t * vz));
          // 線の高さがものより低いときだけさえぎる
          block = dist < e.radius + OCCLUDE.margin && py + (cy - py) * Math.min(1, t) < e.top;
        }
      }
      if (block !== e.hidden) {
        e.hidden = block;
        e.mesh.thinInstanceSetMatrixAt(e.index, block ? ZERO : e.home, true);
      }
    }
  }
}
