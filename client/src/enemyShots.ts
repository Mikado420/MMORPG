import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import { TONGUE_LOOK } from "./lake/lakeConfig";
import { SHOT_LOOK } from "./sceneConfig";

/** 飛んでいる弾1つ（敵1体に1つ） */
interface Shot {
  mesh: Mesh;
  /** 撃ってからの時間（秒）。撃っていなければ -1 */
  t: number;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}

/**
 * 遠くから撃つ敵（弓・呪術・水の魔法）の弾の見た目。server では、構えのあと（act が dash の間）弾が
 * 向いている方へまっすぐ飛ぶ。表示も同じ速さで飛ばし、act が dash でなくなったら（当たった・壁）消す。
 * 引き寄せる弾（レイクトードの舌）は、口から先までのびる細長い形で見せる
 */
export class EnemyShots {
  private shots = new Map<string, Shot>();
  private mats = new Map<string, StandardMaterial>();

  constructor(private scene: Scene) {}

  /** 毎フレーム、敵ごとに呼ぶ（x, z, facing, act は表示している敵の位置と動き。ground は足元の高さ） */
  update(id: string, kind: EnemyKind, act: EnemyAct, x: number, z: number, ground: number, facing: number, dt: number): void {
    const def = ENEMY_DEFS[kind];
    if (!def.shot) return;
    let s = this.shots.get(id);
    if (act !== "dash") {
      if (s && s.t >= 0) {
        s.t = -1;
        s.mesh.setEnabled(false);
      }
      return;
    }
    if (!s) {
      s = { mesh: this.createMesh(id, kind), t: -1, x: 0, z: 0, dirX: 0, dirZ: 1 };
      this.shots.set(id, s);
    }
    if (s.t < 0) {
      s.t = 0;
      s.x = x;
      s.z = z;
      s.dirX = Math.sin(facing);
      s.dirZ = Math.cos(facing);
    }
    s.t = Math.min(def.dashSec, s.t + dt);
    const d = (def.dashDistance / def.dashSec) * s.t;
    s.mesh.rotation.y = Math.atan2(s.dirX, s.dirZ);
    s.mesh.setEnabled(s.t < def.dashSec);
    if (def.shot.pull !== undefined) {
      // 舌：口（敵の位置）から先までの真ん中に置き、長さぶん伸ばす
      s.mesh.position.set(s.x + s.dirX * d * 0.5, ground + TONGUE_LOOK.height, s.z + s.dirZ * d * 0.5);
      s.mesh.scaling.set(1, 1, Math.max(1, d / TONGUE_LOOK.size));
      return;
    }
    s.mesh.position.set(s.x + s.dirX * d, ground + SHOT_LOOK.height, s.z + s.dirZ * d);
  }

  /** 敵が消えたとき */
  remove(id: string): void {
    this.shots.get(id)?.mesh.dispose();
    this.shots.delete(id);
  }

  clear(): void {
    for (const s of this.shots.values()) s.mesh.dispose();
    this.shots.clear();
  }

  private createMesh(id: string, kind: EnemyKind): Mesh {
    const tongue = ENEMY_DEFS[kind].shot?.pull !== undefined ? { color: TONGUE_LOOK.color, size: TONGUE_LOOK.size, stretch: 1 } : null;
    const look = tongue ?? SHOT_LOOK.kinds[kind] ?? SHOT_LOOK.kinds.goblin_archer!;
    const mesh = CreateSphere(`shot-${id}`, { diameter: look.size, segments: 6 }, this.scene);
    // 矢は細長く、呪いの玉は丸く
    mesh.scaling.set(1, 1, look.stretch);
    mesh.material = this.material(look.color);
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  }

  private material(hex: string): StandardMaterial {
    let mat = this.mats.get(hex);
    if (!mat) {
      mat = new StandardMaterial(`shotMat${hex}`, this.scene);
      mat.emissiveColor = Color3.FromHexString(hex);
      mat.diffuseColor = Color3.Black();
      mat.disableLighting = true;
      this.mats.set(hex, mat);
    }
    return mat;
  }
}
