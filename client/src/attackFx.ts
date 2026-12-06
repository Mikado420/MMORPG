import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ATTACK_ARC_DEG, ATTACK_RANGE } from "@mmorpg/shared";
import { ATTACK_FX } from "./sceneConfig";

/**
 * 通常攻撃の見た目（向いている方向に、扇形の斬撃を一瞬だけ出す）。
 * 当たったかどうかには関係しない（当たり判定は server）
 */
export class SwingEffect {
  private mesh: Mesh;
  private mat: StandardMaterial;
  /** 出してからの時間（秒）。出していないときは負 */
  private age = -1;

  /** range（m）と arcDeg（度）は扇形の大きさ。color はなければ通常攻撃の色 */
  constructor(scene: Scene, name: string, range = ATTACK_RANGE, arcDeg = ATTACK_ARC_DEG, color: string = ATTACK_FX.color) {
    const arc = arcDeg / 360;
    this.mesh = CreateDisc(name, { radius: range, arc, tessellation: 24 }, scene);
    // 円板は縦（XY 平面）に作られるので寝かせ、扇形の真ん中が +z（向き 0）になるよう回して形に焼き込む
    const center = Math.PI * arc;
    this.mesh.bakeTransformIntoVertices(Matrix.RotationX(Math.PI / 2).multiply(Matrix.RotationY(center - Math.PI / 2)));
    this.mat = new StandardMaterial(`${name}Mat`, scene);
    this.mat.diffuseColor = Color3.Black();
    this.mat.specularColor = Color3.Black();
    this.mat.emissiveColor = Color3.FromHexString(color);
    this.mat.backFaceCulling = false;
    this.mat.disableLighting = true;
    this.mesh.material = this.mat;
    this.mesh.isPickable = false;
    this.mesh.setEnabled(false);
  }

  /** 足元の位置 (x, groundY, z) で、facing の向きに斬撃を出す */
  play(x: number, groundY: number, z: number, facing: number): void {
    this.mesh.position.set(x, groundY + ATTACK_FX.height, z);
    this.mesh.rotation.y = facing;
    this.age = 0;
    this.mesh.setEnabled(true);
  }

  /** 毎フレーム呼ぶ。広がりながら消えていく */
  update(dt: number): void {
    if (this.age < 0) return;
    this.age += dt;
    const t = this.age / ATTACK_FX.duration;
    if (t >= 1) {
      this.age = -1;
      this.mesh.setEnabled(false);
      return;
    }
    const s = 0.5 + 0.5 * Math.sqrt(t);
    this.mesh.scaling.set(s, 1, s);
    this.mat.alpha = ATTACK_FX.alpha * (1 - t);
  }

  dispose(): void {
    this.mesh.dispose();
    this.mat.dispose();
  }
}
