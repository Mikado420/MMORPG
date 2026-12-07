import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { forestDensity, forestDepth, groundHeight } from "@mmorpg/shared";
import { roadDistance } from "../decor/layout";
import { seededRandom } from "../decor/thin";
import { bakeTemplate, paint } from "../modelKit";
import { SCENE } from "../sceneConfig";
import type { Terrain } from "../terrain/terrain";
import { FOREST_SCENERY as S, FOREST_TREE_COLORS as C } from "./forestConfig";
import { StreamedSet } from "./streamed";

/** 光る茸のひとかたまり（細い柄と、自分で光る丸い傘を数本）。色ごとに1つ作る */
function mushroomClump(scene: Scene, cap: string, i: number): Mesh {
  const parts: Mesh[] = [];
  const spots: Array<[number, number, number]> = [
    [0, 0, 0.5],
    [0.35, 0.2, 0.32],
    [-0.3, 0.25, 0.4],
    [0.15, -0.35, 0.26],
  ];
  spots.forEach(([x, z, h], k) => {
    const stem = paint(CreateCylinder(`ms-${i}-${k}`, { height: h, diameter: 0.07, tessellation: 4 }, scene), C.mushroomStem);
    stem.position.set(x, h / 2, z);
    const head = paint(CreateSphere(`mc-${i}-${k}`, { diameter: 0.34 + h * 0.3, segments: 3 }, scene), cap);
    head.position.set(x, h, z);
    head.scaling.y = 0.45;
    parts.push(stem, head);
  });
  return bakeTemplate(scene, `glowShroom-${i}`, parts, C.mushroomGlow);
}

/** 木漏れ日の光の筋（細長い四角柱。足し合わせて描く、うすい光） */
function shaftMesh(scene: Scene): Mesh {
  const m = CreateCylinder("sunShaft", { height: 1, diameterTop: 1.6, diameterBottom: 3, tessellation: 4 }, scene);
  const mat = new StandardMaterial("sunShaftMat", scene);
  mat.emissiveColor = Color3.FromHexString(C.shaft);
  mat.diffuseColor = Color3.Black();
  mat.disableLighting = true;
  mat.alpha = C.shaftAlpha;
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.backFaceCulling = false;
  mat.fogEnabled = true;
  m.material = mat;
  m.isPickable = false;
  return m;
}

/**
 * 森の光：奥の森の地面で光る茸と、森の縁〜中ほどに差す木漏れ日の光の筋（見た目だけ）。
 * 木と同じく、プレイヤーのまわりだけを描く
 */
export class ForestLights {
  private sets: StreamedSet[];

  constructor(scene: Scene, terrain: Terrain, quality: number) {
    const shrooms = C.mushroomCap.map((c, i) => new StreamedSet(mushroomClump(scene, c, i), S.bucket));
    const shafts = new StreamedSet(shaftMesh(scene), S.bucket);
    this.sets = [...shrooms, shafts];
    const q = Math.min(1, quality);
    const heights = terrain.heights;
    const rand = seededRandom(20261209);
    for (let gz = S.minZ; gz < S.maxZ; gz += S.mushroomSpacing) {
      for (let gx = S.minX; gx < S.maxX; gx += S.mushroomSpacing) {
        const x = gx + (rand() - 0.5) * S.mushroomSpacing;
        const z = gz + (rand() - 0.5) * S.mushroomSpacing;
        const r = rand();
        const h = groundHeight(heights, x, z);
        const deep = forestDepth(x, z, h);
        if (deep <= 0.15 || r > deep * S.mushroomChance * (0.5 + 0.5 * q) || roadDistance(x, z) < 4) continue;
        const s = 0.8 + rand() * 0.9;
        shrooms[Math.floor(rand() * shrooms.length)]!.add(x, terrain.standHeight(x, z) - 0.05, z, rand() * 6.28, s, s, s);
      }
    }
    // 光の筋は、太陽の光の向きに傾けて立てる（上が太陽の側）
    const [lx, ly, lz] = SCENE.sunDirection;
    const toSun = new Vector3(-lx, -ly, -lz).normalize();
    const tilt = Quaternion.FromUnitVectorsToRef(Vector3.Up(), toSun, new Quaternion());
    for (let gz = S.minZ; gz < S.maxZ; gz += S.shaftSpacing) {
      for (let gx = S.minX; gx < S.maxX; gx += S.shaftSpacing) {
        const x = gx + (rand() - 0.5) * S.shaftSpacing;
        const z = gz + (rand() - 0.5) * S.shaftSpacing;
        const r = rand();
        const h = groundHeight(heights, x, z);
        const d = forestDensity(x, z, h);
        if (d < 0.3 || r > S.shaftChance * q * (1 - forestDepth(x, z, h) * 0.7)) continue;
        const len = 14 + rand() * 8;
        // 筋の中ほどが地面の少し上に来るように、太陽の側へずらす
        const c = toSun.scale(len / 2 - 1);
        const m = Matrix.Compose(new Vector3(1, len, 1), tilt, new Vector3(x + c.x, terrain.standHeight(x, z) + c.y, z + c.z));
        shafts.addMatrix(x, z, m);
      }
    }
  }

  show(x: number, z: number, radius: number): void {
    for (const set of this.sets) set.show(x, z, radius);
  }
}
