import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
// thinInstance を使えるようにする（読み込むだけで Mesh に機能が足される）
import "@babylonjs/core/Meshes/thinInstanceMesh";

/**
 * たくさんの同じ形（森の木・茸など）を、プレイヤーのまわり radius（m）の中のものだけ描く。
 * 置く場所は bucket（m）四方の升ごとに行列をためておき、プレイヤーが動いたら近くの升だけをつないで
 * 1回の描画（thin instance）で描き直す。遠くの木を描かないので、森が広くてもスマホで重くなりにくい
 */
export class StreamedSet {
  private buckets = new Map<string, number[]>();
  private count = 0;

  constructor(
    private template: Mesh,
    private bucket: number,
  ) {
    template.isVisible = false;
    template.alwaysSelectAsActiveMesh = false;
    template.freezeWorldMatrix();
  }

  /** 置く場所を1つ足す（行列で） */
  addMatrix(x: number, z: number, m: Matrix): void {
    const key = this.key(Math.floor(x / this.bucket), Math.floor(z / this.bucket));
    let list = this.buckets.get(key);
    if (!list) {
      list = [];
      this.buckets.set(key, list);
    }
    const a = new Array<number>(16);
    m.copyToArray(a);
    list.push(...a);
    this.count++;
  }

  /** 置く場所を1つ足す（位置・向き・大きさで） */
  add(x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number): void {
    const m = Matrix.Compose(new Vector3(sx, sy, sz), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, y, z));
    this.addMatrix(x, z, m);
  }

  /** 足した数（全部の升の合計） */
  get size(): number {
    return this.count;
  }

  /** (cx, cz) から radius（m）の中にある升のものだけを描く */
  show(cx: number, cz: number, radius: number): void {
    const b = this.bucket;
    const r = radius + b * 0.75;
    const parts: number[][] = [];
    let n = 0;
    for (let i = Math.floor((cx - r) / b); i <= Math.floor((cx + r) / b); i++) {
      for (let j = Math.floor((cz - r) / b); j <= Math.floor((cz + r) / b); j++) {
        const list = this.buckets.get(this.key(i, j));
        if (!list || Math.hypot((i + 0.5) * b - cx, (j + 0.5) * b - cz) > r) continue;
        parts.push(list);
        n += list.length;
      }
    }
    if (n === 0) {
      this.template.isVisible = false;
      return;
    }
    const buf = new Float32Array(n);
    let k = 0;
    for (const list of parts) {
      buf.set(list, k);
      k += list.length;
    }
    this.template.thinInstanceSetBuffer("matrix", buf, 16, false);
    this.template.thinInstanceRefreshBoundingInfo(false);
    this.template.isVisible = true;
  }

  private key(i: number, j: number): string {
    return `${i},${j}`;
  }
}
