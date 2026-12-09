import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { paint } from "../modelKit";
import { isNightFx } from "../settings";

/**
 * 夜だけ見える光の部品（窓の明かり・街灯・水晶のまわりの光）を集めて、1つのメッシュにまとめる。
 * 夜の度合いに合わせてだんだん現れる。設定で夜の光の演出を切ると、まったく描かない
 */
export class NightGlow {
  private parts: Mesh[] = [];
  private mesh: Mesh | null = null;
  /** additive なら、重ねて光る（地面の光の円向け） */
  constructor(
    private scene: Scene,
    private name: string,
    private maxAlpha = 1,
    private additive = false,
    private fog = true,
  ) {}

  /** 部品を足す（メッシュの位置・向きは足す前に決めておく） */
  add(mesh: Mesh, color: string): Mesh {
    paint(mesh, color);
    mesh.computeWorldMatrix(true);
    this.parts.push(mesh);
    return mesh;
  }

  /** 地面に寝かせた、ふちへ向かってなめらかに消える光の円（additive の NightGlow で使う） */
  addSoftDisc(x: number, y: number, z: number, radius: number, color: string): void {
    const d = CreateDisc(`${this.name}-d`, { radius, tessellation: 20 }, this.scene);
    d.rotation.x = Math.PI / 2;
    d.position.set(x, y, z);
    const c = Color3.FromHexString(color);
    const pos = d.getVerticesData(VertexBuffer.PositionKind)!;
    const colors = new Float32Array((pos.length / 3) * 4);
    for (let i = 0; i < pos.length / 3; i++) {
      const k = Math.max(0, 1 - Math.hypot(pos[i * 3]!, pos[i * 3 + 1]!) / radius);
      const f = k * k;
      colors.set([c.r * f, c.g * f, c.b * f, 1], i * 4);
    }
    d.setVerticesData(VertexBuffer.ColorKind, colors);
    d.computeWorldMatrix(true);
    this.parts.push(d);
  }

  build(): void {
    if (this.parts.length === 0) return;
    const mesh = Mesh.MergeMeshes(this.parts, true, true);
    if (!mesh) throw new Error(`${this.name} を作れませんでした`);
    mesh.name = this.name;
    const mat = new StandardMaterial(`${this.name}-mat`, this.scene);
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.fogEnabled = this.fog;
    if (this.additive) mat.alphaMode = Constants.ALPHA_ADD;
    mat.disableDepthWrite = this.additive;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    mesh.freezeWorldMatrix();
    this.mesh = mesh;
    this.parts = [];
  }

  /** night は 0（昼）〜 1（夜） */
  update(night: number): void {
    const m = this.mesh;
    if (!m) return;
    const on = isNightFx() && night > 0.02;
    if (m.isEnabled() !== on) m.setEnabled(on);
    if (on) m.visibility = night * this.maxAlpha;
  }
}
