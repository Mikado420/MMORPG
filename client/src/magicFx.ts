import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { CLERIC_SUPPORT_RANGE, SHOT_DEFS, advanceShot, launchShot, type CombatTarget, type ShotKind, type ShotState } from "@mmorpg/shared";
import type { Ground } from "./ground";
import { MAGIC_FX } from "./sceneConfig";

/** 飛んでいる弾の見た目1つ */
interface Flying {
  kind: ShotKind;
  state: ShotState;
  mesh: Mesh;
}

/** 光る効果1つ（爆発・光の柱）。age は出してからの時間（秒） */
interface Flash {
  mesh: Mesh;
  mat: StandardMaterial;
  age: number;
  sec: number;
  /** 大きくなる終わりの倍率 */
  grow: number;
  alpha: number;
}

/**
 * 魔法の見た目（魔力弾・火球・瞬間移動）。自分とほかの人の魔法をここで出す。
 * 弾は server と同じ式（advanceShot）で、見えている敵・壁に当たるまで飛ばす。
 * 当たったかどうかとダメージは server が決める（これは見た目だけ）
 */
export class MagicFx {
  private shots: Flying[] = [];
  private flashes: Flash[] = [];
  private mats = new Map<string, StandardMaterial>();
  /** あとで撃つ矢（速射の2本目以降） */
  private queued: { wait: number; kind: ShotKind; x: number; z: number; facing: number }[] = [];
  /** 入れない場所の判定（server と同じ式） */
  private walkable = (x: number, z: number): boolean => this.ground.walkable(x, z);

  /** targets は弾が当たる、見えている敵の一覧 */
  constructor(
    private scene: Scene,
    private ground: Ground,
    private targets: () => Iterable<CombatTarget>,
  ) {}

  /** (x, z) から facing の向きへ、魔力弾か火球を撃つ */
  fire(kind: ShotKind, x: number, z: number, facing: number): void {
    const look = MAGIC_FX[kind];
    const mesh = CreateSphere(`magic-${kind}`, { diameter: look.size, segments: 8 }, this.scene);
    mesh.material = this.glow(look.color);
    mesh.isPickable = false;
    if ("stretch" in look) {
      mesh.scaling.z = look.stretch;
      mesh.rotation.y = facing;
    }
    const state = launchShot(x, z, facing, SHOT_DEFS[kind].range);
    this.place(mesh, state.x, state.z, look.height);
    this.shots.push({ kind, state, mesh });
  }

  /** 同じ向きに count 本を interval 秒おきに撃つ（1本目はすぐ。速射） */
  fireVolley(kind: ShotKind, x: number, z: number, facing: number, count: number, interval: number): void {
    this.fire(kind, x, z, facing);
    for (let i = 1; i < count; i++) this.queued.push({ wait: interval * i, kind, x, z, facing });
  }

  /** 聖職者の演奏：足元から、効果が届く範囲（CLERIC_SUPPORT_RANGE）まで光の輪が広がる */
  play(skill: 1 | 2, x: number, z: number): void {
    const mesh = CreateCylinder("magic-play", { height: 0.06, diameter: 1, tessellation: 32 }, this.scene);
    this.addFlash(mesh, MAGIC_FX.playColors[skill], MAGIC_FX.playSec, CLERIC_SUPPORT_RANGE * 2, MAGIC_FX.playAlpha);
    this.place(mesh, x, z, 0.15);
  }

  /** 瞬間移動：行く前の場所と、着いた場所に光の柱を立てる */
  blink(fromX: number, fromZ: number, toX: number, toZ: number): void {
    for (const [x, z] of [
      [fromX, fromZ],
      [toX, toZ],
    ] as const) {
      const mesh = CreateCylinder("magic-blink", { height: MAGIC_FX.blinkHeight, diameter: MAGIC_FX.blinkWidth, tessellation: 12 }, this.scene);
      this.addFlash(mesh, MAGIC_FX.blinkColor, MAGIC_FX.blinkSec, 0.4, 0.7);
      this.place(mesh, x, z, MAGIC_FX.blinkHeight / 2);
    }
  }

  update(dt: number): void {
    if (this.queued.length > 0) {
      const waiting = [];
      for (const q of this.queued) {
        q.wait -= dt;
        if (q.wait <= 0) this.fire(q.kind, q.x, q.z, q.facing);
        else waiting.push(q);
      }
      this.queued = waiting;
    }
    if (this.shots.length > 0) {
      const targets = [...this.targets()];
      const rest: Flying[] = [];
      for (const s of this.shots) {
        const def = SHOT_DEFS[s.kind];
        const end = advanceShot(s.state, def.speed * dt, def.radius, targets, this.walkable);
        if (!end) {
          this.place(s.mesh, s.state.x, s.state.z, MAGIC_FX[s.kind].height);
          rest.push(s);
          continue;
        }
        s.mesh.dispose();
        this.burst(s.kind, end.x, end.z);
      }
      this.shots = rest;
    }
    const live: Flash[] = [];
    for (const f of this.flashes) {
      f.age += dt;
      const t = f.age / f.sec;
      if (t >= 1) {
        f.mesh.dispose();
        f.mat.dispose();
        continue;
      }
      const s = 1 + (f.grow - 1) * Math.sqrt(t);
      f.mesh.scaling.set(s, f.mesh.scaling.y, s);
      f.mat.alpha = f.alpha * (1 - t);
      live.push(f);
    }
    this.flashes = live;
  }

  clear(): void {
    for (const s of this.shots) s.mesh.dispose();
    for (const f of this.flashes) {
      f.mesh.dispose();
      f.mat.dispose();
    }
    this.shots = [];
    this.flashes = [];
    this.queued = [];
  }

  /** 当たった・飛びきった場所の光。火球は爆発の半径まで広がる */
  private burst(kind: ShotKind, x: number, z: number): void {
    const def = SHOT_DEFS[kind];
    const look = MAGIC_FX[kind];
    const radius = def.blast > 0 ? def.blast : look.size * 1.5;
    const mesh = CreateSphere(`magic-${kind}-burst`, { diameter: look.size, segments: 8 }, this.scene);
    const grow = (radius * 2) / look.size;
    this.addFlash(mesh, "glow" in look ? look.glow : look.color, MAGIC_FX.burstSec, grow, 0.8);
    this.place(mesh, x, z, look.height);
  }

  private addFlash(mesh: Mesh, color: string, sec: number, grow: number, alpha: number): void {
    const mat = new StandardMaterial("magicFlash", this.scene);
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.FromHexString(color);
    mat.disableLighting = true;
    mat.alpha = alpha;
    mesh.material = mat;
    mesh.isPickable = false;
    this.flashes.push({ mesh, mat, age: 0, sec, grow, alpha });
  }

  private place(mesh: Mesh, x: number, z: number, height: number): void {
    mesh.position.set(x, this.ground.standHeight(x, z) + height, z);
  }

  private glow(hex: string): StandardMaterial {
    let mat = this.mats.get(hex);
    if (!mat) {
      mat = new StandardMaterial(`magicMat${hex}`, this.scene);
      mat.diffuseColor = Color3.Black();
      mat.emissiveColor = Color3.FromHexString(hex);
      mat.disableLighting = true;
      this.mats.set(hex, mat);
    }
    return mat;
  }
}
