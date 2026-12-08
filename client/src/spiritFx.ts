import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { SPIRIT_BIT_EARTH, SPIRIT_BIT_FIRE } from "@mmorpg/shared";
import { SPIRIT_FX } from "./sceneConfig";

/** 魔道士の精霊の見た目（持ち主のそばに浮かぶ光の玉）。呼んでいる精霊は server が決めて知らせる（これは見た目だけ） */
export class SpiritView {
  private fire: Mesh;
  private earth: Mesh;
  private age = 0;

  constructor(scene: Scene, parent: TransformNode, name: string) {
    this.fire = this.make(scene, parent, `${name}Fire`, SPIRIT_FX.fire);
    this.earth = this.make(scene, parent, `${name}Earth`, SPIRIT_FX.earth);
  }

  private make(scene: Scene, parent: TransformNode, name: string, look: { color: string; radius: number; x: number; y: number; z: number }): Mesh {
    const mesh = CreateSphere(name, { diameter: look.radius * 2, segments: 8 }, scene);
    const mat = new StandardMaterial(`${name}Mat`, scene);
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.FromHexString(look.color);
    mat.disableLighting = true;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.parent = parent;
    mesh.position.set(look.x, look.y, look.z);
    mesh.setEnabled(false);
    return mesh;
  }

  /** 呼んでいる精霊（ビット：1 火、2 地）に合わせて出す・消す */
  set(bits: number): void {
    this.fire.setEnabled((bits & SPIRIT_BIT_FIRE) !== 0);
    this.earth.setEnabled((bits & SPIRIT_BIT_EARTH) !== 0);
  }

  /** ふわふわ浮かせる（dt は秒） */
  update(dt: number): void {
    this.age += dt;
    this.fire.position.y = SPIRIT_FX.fire.y + Math.sin(this.age * SPIRIT_FX.bobSpeed) * SPIRIT_FX.bobHeight;
    this.earth.position.y = SPIRIT_FX.earth.y + Math.sin(this.age * SPIRIT_FX.bobSpeed + 2) * SPIRIT_FX.bobHeight;
  }

  dispose(): void {
    for (const m of [this.fire, this.earth]) {
      m.material?.dispose();
      m.dispose();
    }
  }
}
