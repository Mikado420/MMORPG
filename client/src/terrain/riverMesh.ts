import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { RIVERS, resampleRiver, riverSurfaceHeights } from "@mmorpg/shared";
import { RIVER_VIEW as V } from "./riverConfig";

/** 流れの模様：横は両岸に向かって透明になり、縦は流れの筋が入る（縦方向につなぎ目なく繰り返す） */
function flowTexture(scene: Scene): DynamicTexture {
  const size = V.textureSize;
  const tex = new DynamicTexture("riverFlow", { width: size, height: size }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const water = Color3.FromHexString(V.waterColor);
  const streak = Color3.FromHexString(V.streakColor);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const edge = Math.min(1, Math.min(u, 1 - u) / 0.28);
      // 筋：縦に長い波（縦の位置が 0 と 1 でつながるよう、周期は整数）
      const v = y / size;
      const s = Math.sin(u * 17 + Math.sin(v * Math.PI * 4) * 1.4 + v * Math.PI * 6) * Math.sin(u * 7 - v * Math.PI * 2);
      const k = Math.max(0, s - 0.35) * 1.4;
      const i = (y * size + x) * 4;
      img.data[i] = (water.r + (streak.r - water.r) * k) * 255;
      img.data[i + 1] = (water.g + (streak.g - water.g) * k) * 255;
      img.data[i + 2] = (water.b + (streak.b - water.b) * k) * 255;
      img.data[i + 3] = 255 * edge * edge * (3 - 2 * edge) * V.alpha;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.hasAlpha = true;
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.update(false);
  return tex;
}

/** 川の水面（帯の形）を作る。帯は地面のすぐ上を下流へ下る。流れは模様を動かして見せる */
export function createRivers(scene: Scene, heights: Float32Array): void {
  const tex = flowTexture(scene);
  const mat = new StandardMaterial("riverMat", scene);
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = Color3.FromHexString(V.waterColor).scale(0.4);
  mat.specularColor = new Color3(0.3, 0.3, 0.3);
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;

  RIVERS.forEach((_, index) => {
    const pts = resampleRiver(index, V.stepM);
    const ys = riverSurfaceHeights(heights, pts);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let along = 0;
    pts.forEach((p, i) => {
      const prev = pts[Math.max(0, i - 1)]!;
      const next = pts[Math.min(pts.length - 1, i + 1)]!;
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      const half = p.width / 2;
      if (i > 0) along += Math.hypot(p.x - prev.x, p.z - prev.z);
      positions.push(p.x - nx * half, ys[i]!, p.z - nz * half, p.x + nx * half, ys[i]!, p.z + nz * half);
      const v = along / V.tileLengthM;
      uvs.push(0, v, 1, v);
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const mesh = new Mesh(`river-${index}`, scene);
    const vd = new VertexData();
    vd.positions = positions;
    vd.indices = indices;
    vd.uvs = uvs;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    vd.normals = normals.map((n, k) => (k % 3 === 1 ? Math.abs(n) : n));
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
  });

  // 流れ：模様を下流（v が増える向き）へ動かす
  scene.onBeforeRenderObservable.add(() => {
    tex.vOffset -= (scene.getEngine().getDeltaTime() / 1000) * V.flowSpeed;
  });
}
