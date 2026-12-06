import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { HEIGHTMAP_SIZE, LAKE_LEVEL, SEA_LEVEL, colToWorld, isLakeCell, rowToWorld } from "@mmorpg/shared";
import { TERRAIN } from "../sceneConfig";

function waterMaterial(scene: Scene, name: string, color: string): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(color);
  mat.emissiveColor = Color3.FromHexString(color).scale(0.35);
  mat.specularColor = new Color3(0.4, 0.4, 0.4);
  mat.specularPower = 64;
  mat.alpha = TERRAIN.waterAlpha;
  mat.backFaceCulling = false;
  return mat;
}

/** 海（高さ 0m の大きな面）と湖（高さ 24m。湖のマスだけ）の水面を作る */
export function createWater(scene: Scene): void {
  const sea = CreateGround("sea", { width: TERRAIN.seaSize, height: TERRAIN.seaSize }, scene);
  sea.position.y = SEA_LEVEL;
  sea.material = waterMaterial(scene, "seaMat", TERRAIN.seaColor);
  sea.isPickable = false;
  sea.freezeWorldMatrix();

  const lake = createLakeMesh(scene);
  lake.position.y = LAKE_LEVEL;
  lake.material = waterMaterial(scene, "lakeMat", TERRAIN.lakeColor);
  lake.isPickable = false;
  lake.freezeWorldMatrix();
}

/** 湖のマスだけをならべた面。縁は地面（24m より高い）の下にもぐって隠れる */
function createLakeMesh(scene: Scene): Mesh {
  const step = TERRAIN.lakeStep;
  const positions: number[] = [];
  const indices: number[] = [];
  const vertexIndex = new Map<number, number>();
  const vertex = (c: number, r: number): number => {
    const key = r * (HEIGHTMAP_SIZE + 1) + c;
    let idx = vertexIndex.get(key);
    if (idx === undefined) {
      idx = positions.length / 3;
      positions.push(colToWorld(c), 0, rowToWorld(r));
      vertexIndex.set(key, idx);
    }
    return idx;
  };

  for (let r = 0; r < HEIGHTMAP_SIZE; r += step) {
    for (let c = 0; c < HEIGHTMAP_SIZE; c += step) {
      // 区画の4隅と中心のどれかが湖なら面を置く
      const half = step / 2;
      if (!(isLakeCell(c, r) || isLakeCell(c + step, r) || isLakeCell(c, r + step) || isLakeCell(c + step, r + step) || isLakeCell(c + half, r + half))) continue;
      const nw = vertex(c, r);
      const ne = vertex(c + step, r);
      const sw = vertex(c, r + step);
      const se = vertex(c + step, r + step);
      // 上から見て時計回りが表（nw=左上、ne=右上、sw=左下）
      indices.push(sw, nw, se, se, nw, ne);
    }
  }

  const mesh = new Mesh("lake", scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  vd.normals = normals;
  vd.applyToMesh(mesh);
  return mesh;
}
