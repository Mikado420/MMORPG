import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { bridgeDeckHeight, standHeight } from "@mmorpg/shared";
import { seededRandom } from "../decor/thin";
import type { GraphicsLevel } from "../graphics";
import { groundColor } from "../terrain/colors";
import { groundPattern } from "../terrain/patterns";
import type { Terrain } from "../terrain/terrain";
import { GRASS } from "./grassConfig";
import { type DetailSpot, buildDetails, createDetailMaterial, createTuft } from "./grassMeshes";
import type { GrassWindPlugin } from "./grassWind";

interface Tile {
  grass: Mesh | null;
  details: Mesh | null;
}

/**
 * キャラのまわりに、風に揺れる草・小石・小さな花を敷く。
 * 地面を区画（GRASS.tileM）に分け、近い区画だけ作って、遠ざかったら捨てる。
 * 草は「同じ形を1回でまとめて描く」仕組み（thin instance）で描く。量は画質で変える
 */
export class GrassField {
  private tiles = new Map<string, Tile>();
  private tuft: ReturnType<typeof createTuft>;
  private wind: GrassWindPlugin;
  private detailMat: StandardMaterial;
  private radius: number;
  private density: number;
  private extras: number;

  constructor(
    private scene: Scene,
    private terrain: Terrain,
    level: GraphicsLevel,
  ) {
    const q = GRASS.byLevel[level];
    this.radius = q.radius;
    this.density = q.density;
    this.extras = q.extras;
    this.tuft = createTuft(scene, this.radius);
    this.wind = this.tuft.wind;
    this.detailMat = createDetailMaterial(scene);
  }

  /** 最初に、キャラのまわりをまとめて作る */
  prepare(x: number, z: number): void {
    this.update(x, z, 1000);
  }

  /** 毎フレーム呼ぶ。近くの足りない区画を作り、遠くの区画を捨てる */
  update(x: number, z: number, maxBuild: number = GRASS.tilesPerFrame): void {
    this.wind.center.x = x;
    this.wind.center.z = z;
    const size = GRASS.tileM;
    const reach = this.radius + size * 0.71; // 区画の中心からこの距離までなら、どこかが草の範囲に入る
    const ci = Math.floor(x / size);
    const cj = Math.floor(z / size);
    const span = Math.ceil(reach / size);
    const want: { key: string; i: number; j: number; d: number }[] = [];
    const keep = new Set<string>();
    for (let j = cj - span; j <= cj + span; j++) {
      for (let i = ci - span; i <= ci + span; i++) {
        const d = Math.hypot((i + 0.5) * size - x, (j + 0.5) * size - z);
        if (d > reach) continue;
        const key = `${i},${j}`;
        keep.add(key);
        if (!this.tiles.has(key)) want.push({ key, i, j, d });
      }
    }
    for (const [key, tile] of this.tiles) {
      if (keep.has(key)) continue;
      tile.grass?.dispose();
      tile.details?.dispose();
      this.tiles.delete(key);
    }
    want.sort((a, b) => a.d - b.d);
    for (const w of want.slice(0, maxBuild)) this.tiles.set(w.key, this.build(w.i, w.j));
  }

  private build(ti: number, tj: number): Tile {
    const size = GRASS.tileM;
    const rnd = seededRandom((ti * 73856093) ^ (tj * 19349663));
    const heights = this.terrain.heights;
    const tuftCount = Math.round(size * size * this.density);
    const detailCount = Math.round(size * size * this.extras);
    const mats = new Float32Array(tuftCount * 16);
    const cols = new Float32Array(tuftCount * 4);
    const m = new Matrix();
    let n = 0;
    const pebbles: DetailSpot[] = [];
    const flowers: DetailSpot[] = [];

    /** その場所に草が生えるなら、足元の高さと地面の色を返す */
    const sample = (x: number, z: number) => {
      const h = standHeight(heights, x, z);
      if (h < GRASS.minHeight || bridgeDeckHeight(heights, x, z) !== null) return null;
      const dhx = standHeight(heights, x + 0.6, z) - standHeight(heights, x - 0.6, z);
      const dhz = standHeight(heights, x, z + 0.6) - standHeight(heights, x, z - 0.6);
      const ny = 1 / Math.hypot(dhx / 1.2, 1, dhz / 1.2);
      if (ny < GRASS.minFlat) return null;
      const [dirt, cobble, rock] = groundPattern(h, ny, x, z);
      const bare = dirt + rock;
      if (cobble > 0.02 || bare > GRASS.maxBareRatio) return null;
      return { h, ny, bare };
    };

    for (let k = 0; k < tuftCount; k++) {
      const x = (ti + rnd()) * size;
      const z = (tj + rnd()) * size;
      const r = [rnd(), rnd(), rnd(), rnd(), rnd()];
      const s = sample(x, z);
      if (!s || r[0]! < s.bare * 2) continue;
      const big = r[1]! < GRASS.bunchChance ? GRASS.bunchScale : 1;
      const sx = (GRASS.scaleXZ[0] + (GRASS.scaleXZ[1] - GRASS.scaleXZ[0]) * r[2]!) * big;
      const sy = (GRASS.scaleY[0] + (GRASS.scaleY[1] - GRASS.scaleY[0]) * r[3]!) * big;
      Matrix.ComposeToRef(new Vector3(sx, sy, sx), Quaternion.RotationYawPitchRoll(r[4]! * 6.283, 0, 0), new Vector3(x, s.h - 0.03, z), m);
      m.copyToArray(mats, n * 16);
      const [cr, cg, cb] = groundColor(s.h, s.ny, x, z);
      cols.set([cr * GRASS.tintBoost, cg * GRASS.tintBoost, cb * GRASS.tintBoost, 1], n * 4);
      n++;
    }

    for (let k = 0; k < detailCount; k++) {
      const x = (ti + rnd()) * size;
      const z = (tj + rnd()) * size;
      const r = rnd();
      const isFlower = rnd() < GRASS.flowerDensity / (GRASS.flowerDensity + GRASS.pebbleDensity);
      const s = sample(x, z);
      if (!s) continue;
      (isFlower ? flowers : pebbles).push({ x, y: s.h, z, r });
    }

    let grass: Mesh | null = null;
    if (n > 0) {
      grass = new Mesh(`grass-${ti}-${tj}`, this.scene);
      this.tuft.data.applyToMesh(grass);
      grass.material = this.tuft.material;
      grass.thinInstanceSetBuffer("matrix", mats.subarray(0, n * 16), 16, true);
      grass.thinInstanceSetBuffer("color", cols.subarray(0, n * 4), 4, true);
      grass.thinInstanceRefreshBoundingInfo(true);
      grass.isPickable = false;
      grass.receiveShadows = true;
    }
    const details = buildDetails(`grassDetails-${ti}-${tj}`, this.scene, pebbles, flowers, this.detailMat);
    return { grass, details };
  }
}
