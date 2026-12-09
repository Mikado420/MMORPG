import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import { fxMaterial } from "../forest/sporeCloudFx";
import { hoverOf } from "../gorgeEnemyAnim";
import { SCREECH_FX as F } from "./gorgeConfig";

/** 霧の輪1つ（ミストフェアリー1体につき1つ）。霧を吹いているあいだ（dash）、足元から霧の届く半径まで広がる */
interface Ring {
  mesh: Mesh;
  /** 霧を吹き始めてからの時間（秒）。吹いていなければ -1 */
  t: number;
}

/**
 * 霧の渓谷の敵の見た目の効果。server と同じ決まり（shared の数値）で出す：
 * - ミストフェアリー：冷たい霧を吹く（構えが終わって dash に入る）と、体の高さから、霧の届く半径（screech.range）まで輪が広がる
 */
export class GorgeFx {
  private rings = new Map<string, Ring>();
  private mat: StandardMaterial | null = null;
  private last = new Map<string, EnemyAct>();

  constructor(
    private scene: Scene,
    private ground: { standHeight(x: number, z: number): number },
  ) {}

  /** 毎フレーム、敵ごとに呼ぶ（x, z, ground は表示している敵の足元の位置） */
  update(id: string, kind: EnemyKind, act: EnemyAct, alive: boolean, x: number, z: number, ground: number): void {
    const screech = ENEMY_DEFS[kind].screech;
    if (!screech) return;
    const was = this.last.get(id);
    this.last.set(id, act);
    let ring = this.rings.get(id);
    if (alive && act === "dash" && was !== "dash") {
      ring ??= this.create(id);
      ring.t = 0;
    }
    if (!ring || ring.t < 0) return;
    const k = ring.t / F.sec;
    if (k >= 1 || !alive) {
      ring.t = -1;
      ring.mesh.setEnabled(false);
      return;
    }
    const r = screech.range * (0.15 + 0.85 * k);
    ring.mesh.setEnabled(true);
    ring.mesh.position.set(x, Math.max(ground, this.ground.standHeight(x, z)) + hoverOf(kind) * 0.5 + F.ringHeight, z);
    ring.mesh.scaling.set(r, r, r);
    this.mat!.alpha = 0.55 * (1 - k);
  }

  /** 毎フレーム1回：輪の時間を進める */
  tick(dt: number): void {
    for (const r of this.rings.values()) if (r.t >= 0) r.t += dt;
  }

  remove(id: string): void {
    this.rings.get(id)?.mesh.dispose();
    this.rings.delete(id);
    this.last.delete(id);
  }

  clear(): void {
    for (const id of [...this.rings.keys()]) this.remove(id);
  }

  private create(id: string): Ring {
    this.mat ??= fxMaterial(this.scene, "screechMat", F.color, true);
    // 地面に水平な輪（半径1。広げるのは scaling）
    const m = CreateTorus(`screech-${id}`, { diameter: 2, thickness: F.thickness / 4, tessellation: 24 }, this.scene);
    m.material = this.mat;
    m.isPickable = false;
    m.setEnabled(false);
    const ring = { mesh: m, t: -1 };
    this.rings.set(id, ring);
    return ring;
  }
}
