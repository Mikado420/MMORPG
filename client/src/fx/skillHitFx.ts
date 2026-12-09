import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Element } from "@mmorpg/shared";
import type { GraphicsLevel } from "../graphics";
import { SKILL_FX } from "./fxConfig";

/** 使い回す光・粒1つ */
interface Piece {
  mesh: Mesh;
  age: number;
  life: number;
  size: number;
  vx: number;
  vy: number;
  vz: number;
  /** true なら光の玉（大きくなりながら消える）。false なら粒（飛び散って縮む） */
  flash: boolean;
}

/** スキルが当たった所に、属性の色の光の玉と粒を出す（見た目だけ。画質が低いと玉だけ少し出す） */
export class SkillHitFx {
  private pieces: Piece[] = [];
  private next = 0;
  private materials = new Map<Element, StandardMaterial>();
  private sparks: number;

  constructor(
    private scene: Scene,
    level: GraphicsLevel,
  ) {
    this.sparks = SKILL_FX.sparks[level];
    const count = SKILL_FX.pool[level];
    for (let i = 0; i < count; i++) {
      const mesh = CreateSphere(`skillFx${i}`, { diameter: 1, segments: 4 }, scene);
      mesh.isPickable = false;
      mesh.setEnabled(false);
      this.pieces.push({ mesh, age: 1, life: 1, size: 1, vx: 0, vy: 0, vz: 0, flash: false });
    }
  }

  private material(element: Element): StandardMaterial {
    let mat = this.materials.get(element);
    if (!mat) {
      mat = new StandardMaterial(`skillFx-${element}`, this.scene);
      mat.diffuseColor = Color3.Black();
      mat.specularColor = Color3.Black();
      mat.emissiveColor = Color3.FromHexString(SKILL_FX.colors[element]);
      mat.disableLighting = true;
      mat.alpha = 0.85;
      this.materials.set(element, mat);
    }
    return mat;
  }

  private take(element: Element, x: number, y: number, z: number): Piece | null {
    if (this.pieces.length === 0) return null;
    const p = this.pieces[this.next]!;
    this.next = (this.next + 1) % this.pieces.length;
    p.mesh.material = this.material(element);
    p.mesh.position.set(x, y, z);
    p.age = 0;
    p.mesh.setEnabled(true);
    return p;
  }

  /** (x, y, z) に、element の色の光を出す。big は大技（光も粒も大きく・多く） */
  burst(x: number, y: number, z: number, element: Element, big: boolean): void {
    const k = big ? SKILL_FX.bigScale : 1;
    const flash = this.take(element, x, y, z);
    if (flash) Object.assign(flash, { life: SKILL_FX.flashLife, size: SKILL_FX.flashSize * k, vx: 0, vy: 0, vz: 0, flash: true });
    const n = Math.round(this.sparks * k);
    for (let i = 0; i < n; i++) {
      const p = this.take(element, x, y, z);
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const speed = SKILL_FX.sparkSpeed * (0.5 + Math.random() * 0.5) * k;
      Object.assign(p, {
        life: SKILL_FX.sparkLife,
        size: SKILL_FX.sparkSize * k,
        vx: Math.cos(a) * speed,
        vy: SKILL_FX.sparkRise * (0.4 + Math.random()),
        vz: Math.sin(a) * speed,
        flash: false,
      });
    }
  }

  /** 毎フレーム呼ぶ */
  tick(dt: number): void {
    for (const p of this.pieces) {
      if (p.age >= p.life) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.mesh.setEnabled(false);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 9 * dt;
      p.mesh.scaling.setAll(p.flash ? p.size * (0.5 + t) * (1 - t * 0.6) : p.size * (1 - t));
    }
  }
}
