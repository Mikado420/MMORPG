import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { colToWorld, groundHeight, rowToWorld } from "@mmorpg/shared";
import { NightGlow } from "../daynight/nightGlow";
import { paint } from "../modelKit";
import { SCENE } from "../sceneConfig";
import type { Terrain } from "../terrain/terrain";
import { HAZE, HILL_COLOR, LANDMARK_NIGHT, type Cell } from "./landmarkConfig";

/** 目印の部品を集めて、「陰のつく部品」と「自分で光る部品」の2つのメッシュにまとめる（描く回数を減らす） */
export class LandmarkBatch {
  private lit: Mesh[] = [];
  private glow: Mesh[] = [];
  /** 昼だけ見える虹と、夜に明るさが増す水晶 */
  private rainbow: Mesh[] = [];
  private crystal: Mesh[] = [];
  /** 夜に、水晶のまわりの地面をほのかに照らす光の円 */
  readonly halo: NightGlow;
  private built: { rainbow?: StandardMaterial; crystal?: StandardMaterial } = {};

  constructor(
    readonly scene: Scene,
    readonly terrain: Terrain,
  ) {
    this.halo = new NightGlow(scene, "crystalHalo", LANDMARK_NIGHT.haloAlpha, true, false);
  }

  /** マスの番号の場所の地面の高さ（m） */
  ground(cell: Cell): number {
    return groundHeight(this.terrain.heights, colToWorld(cell[0]), rowToWorld(cell[1]));
  }

  /** 部品を足す。色は霧に少し寄せる（遠くの空気の霞み）。hazeAmount で霞みの強さを変えられる */
  add(mesh: Mesh, color: string, glow: boolean | "rainbow" | "crystal" = false, hazeAmount?: number): Mesh {
    paint(mesh, haze(color, hazeAmount ?? (glow ? HAZE.glow : HAZE.lit)));
    (glow === "rainbow" ? this.rainbow : glow === "crystal" ? this.crystal : glow ? this.glow : this.lit).push(mesh);
    return mesh;
  }

  /** 昼夜に合わせて見た目を変える（night は 0：昼 〜 1：夜）。虹は昼だけ、水晶は夜に強く光る */
  setNight(night: number): void {
    this.halo.update(night);
    const r = this.built.rainbow;
    if (r) {
      const a = Math.max(0, 1 - night * 1.4);
      r.alpha = a;
    }
    const c = this.built.crystal;
    if (c) {
      const g = LANDMARK_NIGHT.crystalDay + (1 - LANDMARK_NIGHT.crystalDay) * night;
      c.emissiveColor.set(g, g, g);
    }
  }

  /** 半円などの細い筒（骨・虹・アーチ）。path は点の並び */
  tube(name: string, path: Vector3[], radius: number, color: string, glow: boolean | "rainbow" | "crystal" = false): Mesh {
    return this.add(CreateTube(name, { path, radius, tessellation: 5, cap: Mesh.CAP_ALL }, this.scene), color, glow);
  }

  /**
   * 遠くの丘。地形は遠くまで描かないので、遠くの目印の足元に、霞んだ丘の形を置く
   * （目印が宙に浮いて見えないように）。近づくと本物の地形の下にもぐって見えなくなる
   */
  hill(name: string, x: number, z: number, top: number, radius: number, depth: number): void {
    const m = CreateCylinder(name, { height: depth, diameterTop: radius * 0.3, diameterBottom: radius * 2, tessellation: 10, cap: Mesh.NO_CAP }, this.scene);
    m.position.set(x, top - depth / 2 - 2, z);
    // 上は丘の色、下は霧の色（地平線の霞みにとけ込む）
    const pos = m.getVerticesData(VertexBuffer.PositionKind)!;
    const top3 = Color3.FromHexString(haze(HILL_COLOR, HAZE.hill));
    const fog = Color3.FromHexString(SCENE.fogColor);
    const colors = new Float32Array((pos.length / 3) * 4);
    for (let i = 0; i < pos.length / 3; i++) {
      const t = Math.min(1, Math.max(0, ((pos[i * 3 + 1]! + depth / 2) / depth) / 0.3));
      const k = t * t * (3 - 2 * t);
      colors.set([fog.r + (top3.r - fog.r) * k, fog.g + (top3.g - fog.g) * k, fog.b + (top3.b - fog.b) * k, 1], i * 4);
    }
    m.setVerticesData(VertexBuffer.ColorKind, colors);
    this.lit.push(m);
  }

  /** まとめて表示する。霧の影響を受けない材質にするので、遠くでも見える */
  build(name: string): void {
    this.finish(`${name}-lit`, this.lit, 0.3);
    this.finish(`${name}-glow`, this.glow, 1);
    this.built.rainbow = this.finish(`${name}-rainbow`, this.rainbow, 1, true);
    this.built.crystal = this.finish(`${name}-crystal`, this.crystal, 1);
    this.halo.build();
  }

  private finish(name: string, parts: Mesh[], glow: number, fade = false): StandardMaterial | undefined {
    if (parts.length === 0) return undefined;
    const mesh = Mesh.MergeMeshes(parts, true, true);
    if (!mesh) throw new Error(`${name} を作れませんでした`);
    mesh.name = name;
    const mat = new StandardMaterial(`${name}-mat`, this.scene);
    mat.diffuseColor = Color3.White();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = new Color3(glow, glow, glow);
    mat.backFaceCulling = false;
    mat.fogEnabled = false;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.freezeWorldMatrix();
    if (fade) mat.alpha = 1;
    return mat;
  }
}

/** 色を霧の色に t だけ近づける */
export function haze(hex: string, t: number): string {
  const a = Color3.FromHexString(hex);
  const b = Color3.FromHexString(SCENE.fogColor);
  return Color3.Lerp(a, b, t).toHexString();
}

/** 半円（または弧）の点の並び。from〜to は角度（ラジアン）。point(a) が各点の位置 */
export function arc(from: number, to: number, steps: number, point: (a: number) => Vector3): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i <= steps; i++) out.push(point(from + ((to - from) * i) / steps));
  return out;
}
