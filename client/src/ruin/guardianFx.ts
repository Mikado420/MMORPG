import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, beamOffset, type EnemyAct, type EnemyKind } from "@mmorpg/shared";
import { GUARDIAN_FX as F } from "./ruinConfig";

/** 番人1体ぶんの光 */
interface Fx {
  root: TransformNode;
  /** 光線の向きを変える軸（光線は、ここから前へのびる） */
  pivot: TransformNode;
  eye: Mesh;
  beam: Mesh;
  core: Mesh;
  /** 今の動きになってからの時間（秒） */
  t: number;
  act: EnemyAct;
}

/** 光って見える材質（足し合わせて描き、霧で暗くしない） */
function glowMaterial(scene: Scene, name: string, hex: string, alpha: number): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.emissiveColor = Color3.FromHexString(hex);
  mat.diffuseColor = Color3.Black();
  mat.disableLighting = true;
  mat.alpha = alpha;
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.fogEnabled = false;
  return mat;
}

/**
 * 光線で薙ぎ払う敵（遺跡の番人）の光の見た目。server と同じ時間・同じ式で動かす：
 * - 構え（windup）：目が光り、だんだん強くなる
 * - 光線（dash）：右の端から左の端へ、扇の形に光線がなぎ払う
 * - すき（recover）：背中の核（弱点）が光る
 */
export class GuardianFx {
  private list = new Map<string, Fx>();
  private mats: { eye: StandardMaterial; beam: StandardMaterial; core: StandardMaterial } | null = null;

  constructor(private scene: Scene) {}

  /** 毎フレーム、敵ごとに呼ぶ（x, z, facing, act は表示している敵の位置と動き。ground は足元の高さ） */
  update(id: string, kind: EnemyKind, act: EnemyAct, x: number, z: number, ground: number, facing: number, dt: number): void {
    const def = ENEMY_DEFS[kind];
    if (!def.beam) return;
    const fx = this.list.get(id) ?? this.create(id, def.radius + def.beam.range);
    if (fx.act !== act) {
      fx.act = act;
      fx.t = 0;
    }
    fx.t += dt;
    fx.root.position.set(x, ground, z);
    fx.root.rotation.y = facing;
    fx.eye.setEnabled(act === "windup");
    if (act === "windup") fx.eye.scaling.setAll(0.6 + Math.min(1, fx.t / def.windupSec) * 0.8 + Math.sin(fx.t * 30) * 0.08);
    fx.beam.setEnabled(act === "dash");
    if (act === "dash") fx.pivot.rotation.y = beamOffset(def.beam.arcDeg, fx.t / def.dashSec);
    fx.core.setEnabled(act === "recover");
    if (act === "recover") fx.core.scaling.setAll(1 + Math.sin(fx.t * 9) * 0.18);
  }

  remove(id: string): void {
    this.list.get(id)?.root.dispose();
    this.list.delete(id);
  }

  clear(): void {
    for (const id of [...this.list.keys()]) this.remove(id);
  }

  private create(id: string, length: number): Fx {
    const mats = (this.mats ??= {
      eye: glowMaterial(this.scene, "guardianEyeMat", F.beamColor, 0.9),
      beam: glowMaterial(this.scene, "guardianBeamMat", F.beamColor, 0.55),
      core: glowMaterial(this.scene, "guardianCoreMat", F.coreColor, 0.85),
    });
    const root = new TransformNode(`guardianFx-${id}`, this.scene);
    const pivot = new TransformNode(`guardianBeamPivot-${id}`, this.scene);
    pivot.parent = root;
    pivot.position.y = F.beamHeight;
    const eye = CreateSphere(`guardianEye-${id}`, { diameter: F.eyeSize, segments: 8 }, this.scene);
    eye.position.set(0, F.eyeY, F.eyeZ);
    const beam = CreateBox(`guardianBeam-${id}`, { width: F.beamWidth, height: F.beamWidth * 0.5, depth: length }, this.scene);
    beam.position.z = length / 2;
    beam.parent = pivot;
    const core = CreateSphere(`guardianCore-${id}`, { diameter: F.coreSize, segments: 8 }, this.scene);
    core.position.set(0, F.coreY, F.coreZ);
    for (const [m, mat] of [
      [eye, mats.eye],
      [beam, mats.beam],
      [core, mats.core],
    ] as const) {
      m.material = mat;
      m.isPickable = false;
      m.setEnabled(false);
      if (m !== beam) m.parent = root;
    }
    const fx: Fx = { root, pivot, eye, beam, core, t: 0, act: "idle" };
    this.list.set(id, fx);
    return fx;
  }
}
