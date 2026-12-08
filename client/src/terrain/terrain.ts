import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { HEIGHTMAP_CELL_M, HEIGHTMAP_SIZE, bridgeDeckHeight, colToWorld, inBarrier, inCapitalObstacle, isWalkable, rowToWorld, standHeight, suspensionDeckHeight, towerDeckHeight } from "@mmorpg/shared";
import type { Ground } from "../ground";
import { CAMERA, TERRAIN } from "../sceneConfig";
import { buildChunkData } from "./chunkMesh";
import { graphicsLevel } from "../graphics";
import { PATTERN_KIND, attachGroundDetail } from "./groundDetail";
import { createRivers } from "./riverMesh";
import { createWater } from "./water";

interface Chunk {
  /** 区画の中心（m） */
  cx: number;
  cz: number;
  col0: number;
  row0: number;
  /** 今作ってある LOD（描いていないときは -1） */
  lod: number;
  mesh: Mesh | null;
}

/**
 * 第1大陸の地形。高さデータを区画に分け、カメラからの距離で細かさ（LOD）を切り替える。
 * 近くは細かく、遠くは粗くして、スマホでも重くならないようにする。
 */
export class Terrain implements Ground {
  private chunks: Chunk[] = [];
  private material: StandardMaterial;
  private lodScale: number;

  constructor(
    private scene: Scene,
    /** 高さデータ（server と同じものを入れない場所の判定にも使う） */
    readonly heights: Float32Array,
    lodScale = 1,
  ) {
    this.lodScale = lodScale;
    this.material = new StandardMaterial("terrainMat", scene);
    this.material.specularColor = Color3.Black();
    this.material.backFaceCulling = false;
    attachGroundDetail(this.material, scene, graphicsLevel());

    const cells = TERRAIN.chunkCells;
    for (let row0 = 0; row0 < HEIGHTMAP_SIZE; row0 += cells) {
      for (let col0 = 0; col0 < HEIGHTMAP_SIZE; col0 += cells) {
        this.chunks.push({
          cx: colToWorld(col0 + cells / 2 - 0.5),
          cz: rowToWorld(row0 + cells / 2 - 0.5),
          col0,
          row0,
          lod: -1,
          mesh: null,
        });
      }
    }
    createWater(scene);
    createRivers(scene, heights);
  }

  /** キャラが立つ高さ（足元、m）。橋（吊り橋も）の上では橋の板の高さ、見張り塔の坂・頂上では坂の高さ */
  standHeight(x: number, z: number): number {
    const ground = standHeight(this.heights, x, z);
    const deck = bridgeDeckHeight(this.heights, x, z) ?? suspensionDeckHeight(this.heights, x, z) ?? towerDeckHeight(this.heights, x, z);
    return deck === null ? ground : Math.max(ground, deck);
  }

  /** 聖域の結界が閉じているか（中ボスの記録がない。server から記録が届くまでは閉じている） */
  barrierClosed = true;

  /** その場所に立てるか（server と同じ式） */
  walkable(x: number, z: number, fromX?: number, fromZ?: number): boolean {
    return isWalkable(this.heights, x, z, fromX, fromZ) && !(this.barrierClosed && inBarrier(x, z));
  }

  /** カメラがその点に来ると、王都の建物・城壁の中になるか（屋根より高い所なら、さえぎらない） */
  viewBlocked(x: number, y: number, z: number): boolean {
    return inCapitalObstacle(x, z) && y - this.standHeight(x, z) < CAMERA.buildingTop;
  }

  /** 毎フレーム呼ぶ。カメラの近くから順に、必要な区画を作り直す */
  update(camX: number, camZ: number, maxRebuilds: number = TERRAIN.rebuildsPerFrame): number {
    const half = (TERRAIN.chunkCells * HEIGHTMAP_CELL_M) / 2;
    const todo: { chunk: Chunk; lod: number; dist: number }[] = [];

    for (const chunk of this.chunks) {
      const dist = Math.hypot(chunk.cx - camX, chunk.cz - camZ);
      // 区画の端までの距離で判断する（中心だけだと、近い端が粗いままになる）
      const edge = Math.max(0, dist - half);
      if (edge > TERRAIN.drawDistance) {
        if (chunk.mesh) this.release(chunk);
        continue;
      }
      const lod = this.pickLod(edge, chunk.lod);
      if (lod !== chunk.lod) todo.push({ chunk, lod, dist });
    }

    todo.sort((a, b) => a.dist - b.dist);
    const batch = todo.slice(0, maxRebuilds);
    for (const { chunk, lod } of batch) this.build(chunk, lod);
    return batch.length;
  }

  /** 最初に、キャラの周りをまとめて作る（最初の1フレームで穴だらけに見えないように） */
  prepare(camX: number, camZ: number): void {
    while (this.update(camX, camZ, this.chunks.length) > 0);
  }

  private pickLod(edge: number, current: number): number {
    const d = TERRAIN.lodDistances;
    let lod = 0;
    for (let i = 0; i < d.length; i++) {
      // 今より粗くなる境目には余裕を持たせる
      const margin = current >= 0 && current <= i ? TERRAIN.lodHysteresis : 0;
      if (edge > d[i]! * this.lodScale + margin) lod = i + 1;
    }
    return lod;
  }

  private build(chunk: Chunk, lod: number): void {
    const step = TERRAIN.lodSteps[lod]!;
    const { vd, pattern } = buildChunkData(this.heights, chunk.col0, chunk.row0, TERRAIN.chunkCells, step, step * TERRAIN.skirtPerStep);
    this.release(chunk);
    const mesh = new Mesh(`terrain-${chunk.col0}-${chunk.row0}`, this.scene);
    vd.applyToMesh(mesh);
    mesh.setVerticesData(PATTERN_KIND, pattern, false, 4);
    mesh.material = this.material;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    chunk.mesh = mesh;
    chunk.lod = lod;
  }

  private release(chunk: Chunk): void {
    chunk.mesh?.dispose();
    chunk.mesh = null;
    chunk.lod = -1;
  }
}
