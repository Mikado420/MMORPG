import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
// createInstance を使えるようにする（読み込むだけで Mesh に機能が足される）
import "@babylonjs/core/Meshes/instancedMesh";
import type { Scene } from "@babylonjs/core/scene";

/**
 * 簡易モデルを作る道具。
 * 部品ごとに色（頂点の色）を付けて1つのメッシュにまとめ、同じ形はインスタンスで使い回す。
 * こうすると、敵やアイテムが何体いても描く回数が少なくてすむ（スマホの軽さのため）
 */

/** 部品に色を付ける（まとめたあとも色が残る） */
export function paint(mesh: Mesh, hex: string): Mesh {
  const c = Color3.FromHexString(hex);
  const n = mesh.getTotalVertices();
  const colors = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b, 1], i * 4);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  return mesh;
}

/** 頂点の色をそのまま見せる材質（scene ごとに1つずつ作って使い回す） */
const materials = new WeakMap<Scene, Map<string, StandardMaterial>>();
function colorMaterial(scene: Scene, glow: number): StandardMaterial {
  let perScene = materials.get(scene);
  if (!perScene) {
    perScene = new Map();
    materials.set(scene, perScene);
  }
  const key = String(glow);
  let mat = perScene.get(key);
  if (!mat) {
    mat = new StandardMaterial(`vertexColor-${key}`, scene);
    mat.diffuseColor = Color3.White();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = new Color3(glow, glow, glow);
    perScene.set(key, mat);
  }
  return mat;
}

/**
 * 部品をまとめて、見えない元の形を作る（インスタンスはここから作る）。
 * glow は自分で光る強さ（0〜1。落ちているアイテムを目立たせるのに使う）
 */
export function bakeTemplate(scene: Scene, name: string, parts: Mesh[], glow = 0): Mesh {
  const merged = Mesh.MergeMeshes(parts, true, true);
  if (!merged) throw new Error(`${name} の形を作れませんでした`);
  merged.name = name;
  merged.material = colorMaterial(scene, glow);
  merged.isPickable = false;
  // 元の形は見せない（インスタンスだけを見せる）
  merged.isVisible = false;
  return merged;
}
