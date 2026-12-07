import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import {
  HEIGHTMAP_CELL_M,
  HEIGHTMAP_SIZE,
  cellHeight,
  colToWorld,
  rowToWorld,
} from "@mmorpg/shared";
import { groundColor } from "./colors";
import { groundPattern } from "./patterns";

/**
 * 地形の1区画（chunk）の頂点データを作る。
 * col0/row0 は区画の左上（北西）のマス、cells は区画の1辺のマス数、step は頂点の間隔（マス数）。
 * step が大きいほど粗い（軽い）。区画の継ぎ目のすき間は、縁を下に伸ばしたスカートで隠す。
 */
export function buildChunkData(
  data: Float32Array,
  col0: number,
  row0: number,
  cells: number,
  step: number,
  skirt: number,
): { vd: VertexData; pattern: Float32Array } {
  const n = cells / step + 1; // 1辺の頂点の数
  const total = n * n + 4 * n; // 地面＋4辺のスカート
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 4);
  // 模様の割合（土・石畳・岩。4つめは使わない）
  const pattern = new Float32Array(total * 4);
  const indices: number[] = [];

  // 頂点は (i, j)：i は東向き、j は北向き（行は北が小さいので反転する）
  const vi = (i: number, j: number) => j * n + i;
  const put = (idx: number, col: number, row: number, drop: number) => {
    const h = cellHeight(data, col, row);
    // 高さの傾きから法線を求める（区画が違っても同じ値になるので、継ぎ目が目立たない）
    const dhx = (cellHeight(data, col + 1, row) - cellHeight(data, col - 1, row)) / (2 * HEIGHTMAP_CELL_M);
    const dhz = (cellHeight(data, col, row - 1) - cellHeight(data, col, row + 1)) / (2 * HEIGHTMAP_CELL_M);
    const len = Math.hypot(dhx, 1, dhz);
    const ny = 1 / len;
    positions[idx * 3] = colToWorld(col);
    positions[idx * 3 + 1] = h - drop;
    positions[idx * 3 + 2] = rowToWorld(row);
    normals[idx * 3] = -dhx / len;
    normals[idx * 3 + 1] = ny;
    normals[idx * 3 + 2] = -dhz / len;
    const [r, g, b] = groundColor(h, ny, colToWorld(col), rowToWorld(row));
    // マスごとに少しだけ明るさを変えて、のっぺり見えないようにする
    const v = 1 + (hash(col, row) - 0.5) * 0.08;
    colors[idx * 4] = r * v;
    colors[idx * 4 + 1] = g * v;
    colors[idx * 4 + 2] = b * v;
    colors[idx * 4 + 3] = 1;
    const [dirt, cobble, rock] = groundPattern(h, ny, colToWorld(col), rowToWorld(row));
    pattern[idx * 4] = dirt;
    pattern[idx * 4 + 1] = cobble;
    pattern[idx * 4 + 2] = rock;
  };

  const colAt = (i: number) => Math.min(HEIGHTMAP_SIZE - 1, col0 + i * step);
  const rowAt = (j: number) => Math.min(HEIGHTMAP_SIZE - 1, row0 + cells - j * step);

  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(vi(i, j), colAt(i), rowAt(j), 0);

  // 面の向き：Babylon は左手系なので、上から見て時計回りが表
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = vi(i, j);
      const b = vi(i, j + 1);
      const c = vi(i + 1, j);
      const d = vi(i + 1, j + 1);
      indices.push(a, b, c, c, b, d);
    }
  }

  // スカート：4辺の頂点を skirt[m] 下に複製して壁でつなぐ
  let next = n * n;
  const addSkirt = (edge: number[], flip: boolean) => {
    const base = next;
    for (const e of edge) {
      const i = e % n;
      const j = Math.floor(e / n);
      put(next++, colAt(i), rowAt(j), skirt);
    }
    for (let k = 0; k < edge.length - 1; k++) {
      const t0 = edge[k]!;
      const t1 = edge[k + 1]!;
      const b0 = base + k;
      const b1 = base + k + 1;
      if (flip) indices.push(t0, t1, b0, b0, t1, b1);
      else indices.push(t0, b0, t1, t1, b0, b1);
    }
  };
  const range = Array.from({ length: n }, (_, k) => k);
  addSkirt(range.map((i) => vi(i, 0)), false); // 南
  addSkirt(range.map((i) => vi(i, n - 1)), true); // 北
  addSkirt(range.map((j) => vi(0, j)), true); // 西
  addSkirt(range.map((j) => vi(n - 1, j)), false); // 東

  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  return { vd, pattern };
}

/** マスの番号から 0〜1 の疑似乱数（同じマスなら同じ値） */
function hash(col: number, row: number): number {
  const s = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
