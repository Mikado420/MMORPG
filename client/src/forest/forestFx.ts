import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, slamCenter, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import type { Ground } from "../ground";
import { FOREST_FX as F } from "./forestConfig";
import { SporeCloudFx, fxMaterial } from "./sporeCloudFx";

/**
 * 古樹の森の敵の見た目の効果。server と同じ決まり（shared の数値）で出す：
 * - トレント：構え（windup）のあいだ、叩きつける円を地面に出し、叩きつけ（dash）で土煙の輪を広げる
 * - マッシド・マッシドキングの分身：倒れたら、その場所に胞子の雲を決まった時間だけ出す（中にいると毒になる）
 */
export class ForestFx {
  private warns = new Map<string, Mesh>();
  private alive = new Map<string, boolean>();
  private mats: { warn: StandardMaterial; impact: StandardMaterial } | null = null;
  /** 胞子の雲（マッシドキングの胞子撒きの雲も、ここに出す） */
  readonly clouds: SporeCloudFx;

  constructor(
    private scene: Scene,
    private ground: Ground,
  ) {
    this.clouds = new SporeCloudFx(scene);
  }

  /**
   * 毎フレーム、敵ごとに呼ぶ（x, z, facing, act は表示している敵の位置と動き。
   * deadX, deadZ は server から届いた最新の位置で、倒れたときの胞子の雲の場所に使う）
   */
  update(id: string, kind: EnemyKind, act: EnemyAct, alive: boolean, x: number, z: number, facing: number, deadX: number, deadZ: number): void {
    const def = ENEMY_DEFS[kind];
    if (def.spores) {
      const was = this.alive.get(id);
      this.alive.set(id, alive);
      if (was === true && !alive) this.clouds.add(deadX, this.ground.standHeight(deadX, deadZ), deadZ, def.spores.radius, def.spores.sec);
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
    this.clouds.tick(dt);
  }

  remove(id: string): void {
    this.warns.get(id)?.dispose();
    this.warns.delete(id);
    this.alive.delete(id);
  }

  clear(): void {
    for (const id of [...this.warns.keys()]) this.remove(id);
    this.alive.clear();
    this.clouds.clear();
  }

  private materials() {
    return (this.mats ??= {
      warn: fxMaterial(this.scene, "slamWarnMat", F.warnColor, true),
      impact: fxMaterial(this.scene, "slamImpactMat", F.impactColor, false),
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
}
