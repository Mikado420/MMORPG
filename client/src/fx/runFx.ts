import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { PLAYER_HEIGHT } from "@mmorpg/shared";
import type { GraphicsLevel } from "../graphics";
import { RUN_FX } from "./fxConfig";

/** 使い回す飾り1つ（age が life を超えたら隠す） */
interface Piece {
  mesh: Mesh;
  age: number;
  life: number;
  /** 出した位置と、動く向き（長さは秒速） */
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
}

function fxMaterial(scene: Scene, name: string, color: string, alpha: number): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.emissiveColor = Color3.FromHexString(color);
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.alpha = alpha;
  return mat;
}

/** 使い回しの置き場（空いているものを1つ取り出す） */
class Pool {
  readonly items: Piece[] = [];
  private next = 0;

  constructor(count: number, make: (i: number) => Mesh) {
    for (let i = 0; i < count; i++) {
      const mesh = make(i);
      mesh.isPickable = false;
      mesh.setEnabled(false);
      this.items.push({ mesh, age: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0 });
    }
  }

  /** いちばん古いものを使い回して出す */
  spawn(life: number, x: number, y: number, z: number, vx = 0, vz = 0): Piece | null {
    if (this.items.length === 0) return null;
    const p = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    Object.assign(p, { age: 0, life, x, y, z, vx, vz });
    p.mesh.setEnabled(true);
    return p;
  }

  /** 進めて、終わったものを隠す。f は 0〜1 の経過 */
  tick(dt: number, each: (p: Piece, t: number) => void): void {
    for (const p of this.items) {
      if (p.age >= p.life) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.mesh.setEnabled(false);
        continue;
      }
      each(p, t);
    }
  }
}

/**
 * 走るときの飾り：土ぼこり、ダッシュ中の風の線、回避の残像。
 * 重さは画質で変える（低では土ぼこりと風の線を出さない）。すべて見た目だけ
 */
export class RunFx {
  private dust: Pool;
  private wind: Pool;
  private ghosts: Pool;
  private dustClock = 0;
  private windClock = 0;
  private ghostClock = 0;

  constructor(scene: Scene, level: GraphicsLevel) {
    const dustMat = fxMaterial(scene, "dustMat", RUN_FX.dustColor, RUN_FX.dustAlpha);
    const windMat = fxMaterial(scene, "windMat", RUN_FX.windColor, RUN_FX.windAlpha);
    const ghostMat = fxMaterial(scene, "ghostMat", RUN_FX.afterimageColor, RUN_FX.afterimageAlpha);
    this.dust = new Pool(RUN_FX.dustPool[level], (i) => {
      const m = CreateSphere(`dust${i}`, { diameter: 1, segments: 4 }, scene);
      m.material = dustMat;
      return m;
    });
    this.wind = new Pool(RUN_FX.windPool[level], (i) => {
      const m = CreateBox(`wind${i}`, { width: RUN_FX.windWidth, height: RUN_FX.windWidth, depth: RUN_FX.windLength }, scene);
      m.material = windMat;
      return m;
    });
    this.ghosts = new Pool(RUN_FX.afterimagePool[level], (i) => {
      const m = CreateCapsule(`ghost${i}`, { radius: 0.32, height: PLAYER_HEIGHT, tessellation: 8, subdivisions: 2 }, scene);
      m.material = ghostMat;
      return m;
    });
  }

  /**
   * 毎フレーム呼ぶ。foot は足元の位置、facing は向き、speed は進む速さ（m/秒）
   */
  update(dt: number, foot: Vector3, facing: number, speed: number, dashing: boolean, dodging: boolean): void {
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);

    this.dustClock += dt;
    if (speed >= RUN_FX.dustMinSpeed && this.dustClock >= RUN_FX.dustInterval) {
      this.dustClock = 0;
      // 足元から後ろへ、少し散らして出す
      const sx = (Math.random() - 0.5) * 0.5;
      this.dust.spawn(RUN_FX.dustLife, foot.x - fx * 0.3 + sx, foot.y + 0.1, foot.z - fz * 0.3 + sx, -fx * 0.8, -fz * 0.8);
    }
    this.dust.tick(dt, (p, t) => {
      // ふくらんでから、しぼんで消える
      const s = RUN_FX.dustSize * Math.sin(Math.PI * Math.sqrt(t)) + 0.01;
      p.mesh.position.set(p.x + p.vx * p.age, p.y + RUN_FX.dustRise * t, p.z + p.vz * p.age);
      p.mesh.scaling.setAll(s);
    });

    this.windClock += dt;
    if (dashing && this.windClock >= RUN_FX.windInterval) {
      this.windClock = 0;
      // キャラのまわりの、前から後ろへ流れる線
      const a = Math.random() * Math.PI * 2;
      const r = RUN_FX.windSpread * (0.5 + Math.random() * 0.5);
      const x = foot.x + fx * 2 + Math.cos(a) * r;
      const z = foot.z + fz * 2 + Math.sin(a) * r;
      const p = this.wind.spawn(RUN_FX.windLife, x, foot.y + 0.3 + Math.random() * 2.2, z, -fx * speed * 1.6, -fz * speed * 1.6);
      if (p) p.mesh.rotation.y = facing;
    }
    this.wind.tick(dt, (p, t) => {
      p.mesh.position.set(p.x + p.vx * p.age, p.y, p.z + p.vz * p.age);
      p.mesh.visibility = 1 - t;
    });

    this.ghostClock += dt;
    if (dodging && this.ghostClock >= RUN_FX.afterimageInterval) {
      this.ghostClock = 0;
      const p = this.ghosts.spawn(RUN_FX.afterimageLife, foot.x, foot.y + PLAYER_HEIGHT / 2, foot.z);
      if (p) p.mesh.rotation.y = facing;
    }
    this.ghosts.tick(dt, (p, t) => {
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.visibility = 1 - t;
      p.mesh.scaling.set(1 - 0.3 * t, 1, 1 - 0.3 * t);
    });
  }
}
