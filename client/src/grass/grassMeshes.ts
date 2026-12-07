import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { seededRandom } from "../decor/thin";
import { GRASS } from "./grassConfig";
import { GrassWindPlugin } from "./grassWind";

const range = ([a, b]: readonly [number, number] | readonly number[], r: number) => a! + (b! - a!) * r;

/**
 * 草の1束の元の形（細い三角の葉を数枚、少し外へ傾けて立てる）。足元が y=0。色は根元が暗く先が明るい。
 * 形のデータ（data）と材質を返す。区画ごとに別のメッシュを作る（同じ形を共有すると、まとめて描く位置が上書きされるため）
 */
export function createTuft(scene: Scene, radius: number): { data: VertexData; material: StandardMaterial; wind: GrassWindPlugin } {
  const rnd = seededRandom(77);
  const n = GRASS.bladesPerTuft;
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const yaw = rnd() * Math.PI * 2;
    const ox = Math.cos(yaw) * GRASS.tuftRadius * rnd();
    const oz = Math.sin(yaw) * GRASS.tuftRadius * rnd();
    const lean = GRASS.bladeLean * (0.5 + rnd());
    const h = range(GRASS.bladeHeight, rnd());
    const face = rnd() * Math.PI; // 葉の向き
    const wx = (Math.cos(face) * GRASS.bladeWidth) / 2;
    const wz = (Math.sin(face) * GRASS.bladeWidth) / 2;
    const base = positions.length / 3;
    positions.push(ox - wx, 0, oz - wz, ox + wx, 0, oz + wz, ox + Math.cos(yaw) * lean, h, oz + Math.sin(yaw) * lean);
    for (const shade of [GRASS.baseShade, GRASS.baseShade, GRASS.tipShade]) colors.push(shade, shade, shade, 1);
    for (let k = 0; k < 3; k++) normals.push(0, 1, 0);
    indices.push(base, base + 1, base + 2);
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.colors = colors;
  vd.normals = normals;
  vd.indices = indices;
  const mat = new StandardMaterial("grassMat", scene);
  mat.diffuseColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  const wind = new GrassWindPlugin(mat, radius);
  return { data: vd, material: mat, wind };
}

/** 小石・花の材質（頂点の色をそのまま見せる） */
export function createDetailMaterial(scene: Scene): StandardMaterial {
  const mat = new StandardMaterial("grassDetailMat", scene);
  mat.diffuseColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  return mat;
}

/** 小石・花の位置（足元の高さを含む） */
export interface DetailSpot {
  x: number;
  y: number;
  z: number;
  r: number;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * 1区画ぶんの小石と花を、1つのメッシュにまとめて作る。
 * 小石はつぶれた八面体、花は細い茎の先に小さなひし形の花。r は同じ場所から決まる乱数（0〜1）
 */
export function buildDetails(name: string, scene: Scene, pebbles: DetailSpot[], flowers: DetailSpot[], mat: StandardMaterial): Mesh | null {
  if (pebbles.length + flowers.length === 0) return null;
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const addShape = (verts: number[][], norms: number[][], color: number[], tris: number[][]) => {
    const base = positions.length / 3;
    verts.forEach((v, i) => {
      positions.push(v[0]!, v[1]!, v[2]!);
      colors.push(color[0]!, color[1]!, color[2]!, 1);
      normals.push(...norms[i]!);
    });
    for (const t of tris) indices.push(base + t[0]!, base + t[1]!, base + t[2]!);
  };
  // 八面体：上・下・東西南北の4点
  const octaTris = [[0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 2], [1, 3, 2], [1, 4, 3], [1, 5, 4], [1, 2, 5]];
  for (const p of pebbles) {
    const s = range(GRASS.pebbleSize, p.r);
    const sy = s * 0.55;
    const c = rgb(GRASS.pebbleColors[Math.floor(p.r * 997) % GRASS.pebbleColors.length]!);
    const verts = [[0, sy, 0], [0, -sy * 0.3, 0], [s, 0, 0], [0, 0, s * 0.8], [-s, 0, 0], [0, 0, -s * 0.8]].map(([x, y, z]) => [p.x + x!, p.y + y!, p.z + z!]);
    const norms = [[0, 1, 0], [0, -1, 0], [0.7, 0.4, 0], [0, 0.4, 0.7], [-0.7, 0.4, 0], [0, 0.4, -0.7]];
    addShape(verts, norms, c, octaTris);
  }
  const stem = rgb(GRASS.stemColor);
  for (const p of flowers) {
    const h = range(GRASS.flowerHeight, p.r);
    const c = rgb(GRASS.flowerColors[Math.floor(p.r * 991) % GRASS.flowerColors.length]!);
    addShape([[p.x - 0.015, p.y, p.z], [p.x + 0.015, p.y, p.z], [p.x, p.y + h, p.z]], [[0, 1, 0], [0, 1, 0], [0, 1, 0]], stem, [[0, 1, 2]]);
    const q = 0.075;
    const hv = [[0, h + 0.05, 0], [0, h - 0.02, 0], [q, h, 0], [0, h, q], [-q, h, 0], [0, h, -q]].map(([x, y, z]) => [p.x + x!, p.y + y!, p.z + z!]);
    addShape(hv, hv.map(() => [0, 1, 0]), c, octaTris);
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.colors = colors;
  vd.normals = normals;
  vd.indices = indices;
  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}
