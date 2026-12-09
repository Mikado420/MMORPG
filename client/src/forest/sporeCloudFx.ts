import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { FOREST_FX as F } from "./forestConfig";

/** 胞子の雲1つぶん */
interface Cloud {
  root: TransformNode;
  puffs: Mesh[];
  /** 出てからの時間と、消えるまでの時間（秒） */
  t: number;
  life: number;
}

/** 半透明の材質（霧で消えすぎないよう、霧はかけない） */
export function fxMaterial(scene: Scene, name: string, hex: string, add: boolean, alpha = 0.4): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.emissiveColor = Color3.FromHexString(hex);
  mat.diffuseColor = Color3.Black();
  mat.disableLighting = true;
  mat.alpha = alpha;
  if (add) mat.alphaMode = Constants.ALPHA_ADD;
  mat.backFaceCulling = false;
  return mat;
}

/**
 * ポイズンスポアの雲の見た目（マッシド・マッシドキングの分身が倒れた所と、マッシドキングの胞子撒きが作動した所）。
 * 中にいると毒になるのは server が決める。ここでは同じ場所・同じ時間だけ見せる
 */
export class SporeCloudFx {
  private clouds: Cloud[] = [];
  private mats: { spore: StandardMaterial; core: StandardMaterial } | null = null;

  constructor(private scene: Scene) {}

  /** (x, y, z) に、半径 radius（m）の雲を life（秒）出す */
  add(x: number, y: number, z: number, radius: number, life: number): void {
    const mats = (this.mats ??= {
      spore: fxMaterial(this.scene, "sporeMat", F.sporeColor, false, F.sporeAlpha),
      core: fxMaterial(this.scene, "sporeCoreMat", F.sporeCore, true, F.sporeCoreAlpha),
    });
    const root = new TransformNode("sporeCloud", this.scene);
    root.position.set(x, y, z);
    const puffs: Mesh[] = [];
    for (let i = 0; i < F.sporePuffs; i++) {
      const a = (i / F.sporePuffs) * Math.PI * 2;
      const r = i === 0 ? 0 : radius * 0.55;
      const p = CreateSphere(`sporePuff-${i}`, { diameter: radius * (i === 0 ? 1.3 : 0.9), segments: 6 }, this.scene);
      p.material = i % 3 === 0 ? mats.core : mats.spore;
      p.position.set(Math.cos(a) * r, 0.8, Math.sin(a) * r);
      p.scaling.y = 0.6;
      p.isPickable = false;
      p.parent = root;
      puffs.push(p);
    }
    this.clouds.push({ root, puffs, t: 0, life });
  }

  /** 毎フレーム1回：ふくらませ、終わりに向かって薄く消す */
  tick(dt: number): void {
    for (const c of this.clouds) {
      c.t += dt;
      const k = c.t / c.life;
      // 出てすぐふくらみ、終わりに向かって薄く消える
      const grow = Math.min(1, c.t / 0.4);
      const fade = k > 0.75 ? Math.max(0, (1 - k) / 0.25) : 1;
      c.root.scaling.setAll(Math.max(0.01, grow * fade));
      c.root.rotation.y += dt * 0.4;
      c.puffs.forEach((p, i) => (p.position.y = 0.8 + 0.25 * Math.sin(c.t * 2 + i)));
    }
    for (const c of this.clouds.filter((q) => q.t >= q.life)) c.root.dispose();
    this.clouds = this.clouds.filter((q) => q.t < q.life);
  }

  clear(): void {
    for (const c of this.clouds) c.root.dispose();
    this.clouds = [];
  }
}
