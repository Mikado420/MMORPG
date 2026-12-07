import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, slamCenter, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import type { Ground } from "../ground";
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
function fxMaterial(scene: Scene, name: string, hex: string, add: boolean, alpha = 0.4): StandardMaterial {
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
 * 古樹の森の敵の見た目の効果。server と同じ決まり（shared の数値）で出す：
 * - 樹人：構え（windup）のあいだ、叩きつける円を地面に出し、叩きつけ（dash）で土煙の輪を広げる
 * - 毒キノコ人：倒れたら、その場所に胞子の雲を決まった時間だけ出す（中にいると毒になる）
 */
export class ForestFx {
  private warns = new Map<string, Mesh>();
  private alive = new Map<string, boolean>();
  private clouds: Cloud[] = [];
  private mats: { warn: StandardMaterial; impact: StandardMaterial; spore: StandardMaterial; core: StandardMaterial } | null = null;

  constructor(
    private scene: Scene,
    private ground: Ground,
  ) {}

  /**
   * 毎フレーム、敵ごとに呼ぶ（x, z, facing, act は表示している敵の位置と動き。
   * deadX, deadZ は server から届いた最新の位置で、倒れたときの胞子の雲の場所に使う）
   */
  update(id: string, kind: EnemyKind, act: EnemyAct, alive: boolean, x: number, z: number, facing: number, deadX: number, deadZ: number): void {
    const def = ENEMY_DEFS[kind];
    if (def.spores) {
      const was = this.alive.get(id);
      this.alive.set(id, alive);
      if (was === true && !alive) this.addCloud(deadX, deadZ, def.spores.radius, def.spores.sec);
    }
    if (!def.slam) return;
    const warn = this.warns.get(id) ?? this.createWarn(id, def.slam.radius);
    const show = alive && (act === "windup" || act === "dash");
    warn.setEnabled(show);
    if (!show) return;
    const c = slamCenter(def, x, z, facing);
    warn.position.set(c.x, this.ground.standHeight(c.x, c.z) + 0.15, c.z);
    warn.material = act === "dash" ? this.mats!.impact : this.mats!.warn;
    warn.scaling.set(act === "dash" ? 1.15 : 1, 1, act === "dash" ? 1.15 : 1);
  }

  /** 構えの進み具合で、予告の円を濃くする（毎フレーム1回） */
  tick(dt: number): void {
    if (this.mats) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 90);
      this.mats.warn.alpha = F.warnAlphaMin + (F.warnAlphaMax - F.warnAlphaMin) * pulse;
    }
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

  remove(id: string): void {
    this.warns.get(id)?.dispose();
    this.warns.delete(id);
    this.alive.delete(id);
  }

  clear(): void {
    for (const id of [...this.warns.keys()]) this.remove(id);
    this.alive.clear();
    for (const c of this.clouds) c.root.dispose();
    this.clouds = [];
  }

  private materials() {
    return (this.mats ??= {
      warn: fxMaterial(this.scene, "slamWarnMat", F.warnColor, true),
      impact: fxMaterial(this.scene, "slamImpactMat", F.impactColor, false),
      spore: fxMaterial(this.scene, "sporeMat", F.sporeColor, false, F.sporeAlpha),
      core: fxMaterial(this.scene, "sporeCoreMat", F.sporeCore, true, F.sporeCoreAlpha),
    });
  }

  private createWarn(id: string, radius: number): Mesh {
    const mats = this.materials();
    const m = CreateCylinder(`slamWarn-${id}`, { height: 0.3, diameter: radius * 2, tessellation: 28 }, this.scene);
    m.material = mats.warn;
    m.isPickable = false;
    m.setEnabled(false);
    this.warns.set(id, m);
    return m;
  }

  private addCloud(x: number, z: number, radius: number, life: number): void {
    const mats = this.materials();
    const root = new TransformNode("sporeCloud", this.scene);
    root.position.set(x, this.ground.standHeight(x, z), z);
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
}
