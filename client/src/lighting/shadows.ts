import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GraphicsLevel } from "../graphics";
import { SHADOW } from "./lightConfig";

/** 影を落とす物の一覧（キャラ・敵）。影のない場面（洞窟など）では使われないだけ */
const casters = new Set<AbstractMesh>();
let active = false;

/** キャラや敵のメッシュを、影を落とす物として登録する（消えたら自動で外れる） */
export function castShadow(mesh: AbstractMesh): void {
  if (!active) return;
  casters.add(mesh);
  mesh.onDisposeObservable.addOnce(() => casters.delete(mesh));
}

/**
 * 太陽からの影。プレイヤーのまわり（SHADOW.range）だけに落とす。
 * 足元には丸い影も置く（画質「低」は影の計算をせず、これだけ）
 */
export class Shadows {
  private gen: ShadowGenerator | null = null;
  private blob: Mesh | null = null;
  private since = 99;
  private dir: Vector3;

  constructor(private scene: Scene, private sun: DirectionalLight, level: GraphicsLevel) {
    active = true;
    this.dir = sun.direction.normalize();
    const size = SHADOW.byLevel[level];
    if (size > 0) {
      const r = SHADOW.range;
      sun.autoUpdateExtends = false;
      sun.orthoLeft = -r;
      sun.orthoRight = r;
      sun.orthoTop = r;
      sun.orthoBottom = -r;
      sun.shadowMinZ = 1;
      sun.shadowMaxZ = SHADOW.depth;
      const gen = new ShadowGenerator(size, sun);
      gen.setDarkness(SHADOW.darkness);
      gen.bias = SHADOW.bias;
      gen.normalBias = SHADOW.normalBias;
      if (level === "high") {
        gen.usePercentageCloserFiltering = true;
        gen.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
      } else {
        gen.usePoissonSampling = true;
      }
      this.gen = gen;
    }
    this.blob = this.makeBlob(level);
  }

  private makeBlob(level: GraphicsLevel): Mesh {
    const m = CreateDisc("blobShadow", { radius: SHADOW.blobSize / 2, tessellation: 16 }, this.scene);
    m.rotation.x = Math.PI / 2;
    const mat = new StandardMaterial("blobShadowMat", this.scene);
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    mat.alpha = SHADOW.blobAlpha[level];
    mat.disableLighting = true;
    mat.zOffset = -2;
    m.material = mat;
    m.isPickable = false;
    return m;
  }

  /** 地面（terrain の区画など）に影を受けさせる */
  receive(mesh: AbstractMesh): void {
    mesh.receiveShadows = true;
  }

  /** 毎フレーム呼ぶ。x, z はプレイヤーの位置、footY は足元の高さ */
  update(dt: number, x: number, footY: number, z: number): void {
    this.blob?.position.set(x, footY + SHADOW.blobLift, z);
    const gen = this.gen;
    if (!gen) return;
    // 光はプレイヤーの手前（太陽の側）に置く
    this.sun.position.set(x - this.dir.x * SHADOW.lightBack, footY - this.dir.y * SHADOW.lightBack, z - this.dir.z * SHADOW.lightBack);
    this.since += dt;
    if (this.since < SHADOW.refreshSec) return;
    this.since = 0;
    // 範囲の中にいる物だけを影の計算に入れる
    const list = gen.getShadowMap()!.renderList!;
    list.length = 0;
    const r2 = SHADOW.range * SHADOW.range;
    for (const m of casters) {
      const p = m.getAbsolutePosition();
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < r2) list.push(m);
    }
  }
}
