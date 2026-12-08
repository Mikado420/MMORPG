import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
// thinInstance を使えるようにする（読み込むだけで Mesh に機能が足される）
import "@babylonjs/core/Meshes/thinInstanceMesh";

/** 置く1つぶん（位置・向き・大きさ） */
export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
  /** 前へ傾ける角度（ラジアン。なければ 0。+z の端が下がる向きが正） */
  pitch?: number;
}

/**
 * 元の形を、たくさんの場所に1回の描画でまとめて置く（スマホの軽さのため）。
 * 置いたあとは動かないので、行列は固定する（updatable なら、あとから1つずつ書き換えられる）
 */
export function placeAll(template: Mesh, list: readonly Placement[], updatable = false): void {
  if (list.length === 0) {
    template.dispose();
    return;
  }
  const buf = new Float32Array(list.length * 16);
  const m = new Matrix();
  list.forEach((p, i) => {
    Matrix.ComposeToRef(new Vector3(p.sx, p.sy, p.sz), Quaternion.RotationYawPitchRoll(p.yaw, p.pitch ?? 0, 0), new Vector3(p.x, p.y, p.z), m);
    m.copyToArray(buf, i * 16);
  });
  template.thinInstanceSetBuffer("matrix", buf, 16, !updatable);
  template.isVisible = true;
  template.alwaysSelectAsActiveMesh = false;
  template.thinInstanceRefreshBoundingInfo(true);
  template.freezeWorldMatrix();
}

/** 同じ番号なら同じ並びを返す疑似乱数（置く場所がいつも同じになる） */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
