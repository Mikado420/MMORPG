import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import { fxMaterial } from "../forest/sporeCloudFx";
import { hoverOf } from "../gorgeEnemyAnim";
import { SCREECH_FX, TAIL_FX } from "./gorgeConfig";

/** 霧の輪1つ（ミストフェアリー1体につき1つ）。霧を吹いているあいだ（dash）、足元から霧の届く半径まで広がる */
interface Ring {
  mesh: Mesh;
  /** 尾の薙ぎ払いの輪か（false なら冷たい霧の輪） */
  tail: boolean;
  /** 霧を吹き始めてからの時間（秒）。吹いていなければ -1 */
  t: number;
}

/**
 * 霧の渓谷の敵の見た目の効果。server と同じ決まり（shared の数値）で出す：
 * - ミストドラゴン：尾の薙ぎ払い（構えが終わって dash に入る）で、体のまわりに尾の届く半径（tail.range）まで輪が広がる
 * - ミストフェアリー：冷たい霧を吹く（構えが終わって dash に入る）と、体の高さから、霧の届く半径（screech.range）まで輪が広がる
 */
export class GorgeFx {
  private rings = new Map<string, Ring>();
  private mats: Record<"mist" | "tail", StandardMaterial | null> = { mist: null, tail: null };
  private last = new Map<string, EnemyAct>();

  constructor(
    private scene: Scene,
    private ground: { standHeight(x: number, z: number): number },
  ) {}

  /** 毎フレーム、敵ごとに呼ぶ（x, z, ground は表示している敵の足元の位置） */
  update(id: string, kind: EnemyKind, act: EnemyAct, alive: boolean, x: number, z: number, ground: number, tail = false): void {
    const def = ENEMY_DEFS[kind];
    if (!def.screech && !def.tail) return;
    // 尾のある敵は、尾の構えのときだけ輪を出す（ふつうの急降下では出さない）
    const isTail = !!def.tail;
    const range = isTail ? def.tail!.range + def.radius : def.screech!.range;
    const F = isTail ? TAIL_FX : SCREECH_FX;
    const was = this.last.get(id);
    this.last.set(id, act);
    let ring = this.rings.get(id);
    if (alive && act === "dash" && was !== "dash" && (!isTail || tail)) {
      ring ??= this.create(id, isTail);
      ring.t = 0;
    }
    if (!ring || ring.t < 0) return;
    const k = ring.t / F.sec;
    if (k >= 1 || !alive) {
      ring.t = -1;
      ring.mesh.setEnabled(false);
      return;
    }
    const r = range * (0.15 + 0.85 * k);
    ring.mesh.setEnabled(true);
    ring.mesh.position.set(x, Math.max(ground, this.ground.standHeight(x, z)) + hoverOf(kind) * 0.5 + F.ringHeight, z);
    ring.mesh.scaling.set(r, r, r);
    this.mats[isTail ? "tail" : "mist"]!.alpha = 0.55 * (1 - k);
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

  private create(id: string, tail: boolean): Ring {
    const F = tail ? TAIL_FX : SCREECH_FX;
    const key = tail ? "tail" : "mist";
    const mat = (this.mats[key] ??= fxMaterial(this.scene, `${key}RingMat`, F.color, true));
    // 地面に水平な輪（半径1。広げるのは scaling）
    const m = CreateTorus(`screech-${id}`, { diameter: 2, thickness: F.thickness / 4, tessellation: 24 }, this.scene);
    m.material = mat;
    m.isPickable = false;
    m.setEnabled(false);
    const ring = { mesh: m, tail, t: -1 };
    this.rings.set(id, ring);
    return ring;
  }
}
