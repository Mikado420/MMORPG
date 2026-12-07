import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { LAKE_LEVEL, lakeWeight } from "@mmorpg/shared";
import { seededRandom } from "../decor/thin";
import type { Terrain } from "../terrain/terrain";
import { MIST } from "./lakeConfig";

/** 霧の1枚。tile の中の決まった場所（ox, oz）にあり、漂う向き・ゆれの位相を持つ */
interface Bank {
  mesh: Mesh;
  ox: number;
  oz: number;
  dir: number;
  phase: number;
}

/** 真ん中が白く、ふちへ行くほど透明になる、ぼかした楕円の模様 */
function mistTexture(scene: Scene): DynamicTexture {
  const size = 128;
  const tex = new DynamicTexture("lakeMistTex", { width: size, height: size }, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/** v を 0〜size の範囲に巡らせる */
function wrap(v: number, size: number): number {
  return ((v % size) + size) % size;
}

/**
 * 朝霧：低く漂う、うすい霧の板（いつもカメラのほうを向く板）。
 * 板は、プレイヤーを中心にした MIST.tile 四方の中に並べ、プレイヤーが動くと反対側へ巡らせる
 * （板は地面に対しては止まって見え、どこへ歩いてもまわりに霧がある）。
 * 1枚ごとに、その場所の湖らしさで濃さを変える（草原には出ない）。湖から離れたら描かない。
 * quality で枚数を減らし、0 なら作らない
 */
export class LakeMist {
  private banks: Bank[] = [];
  private material: StandardMaterial | null = null;
  private time = 0;
  private shown = true;

  constructor(
    scene: Scene,
    private terrain: Terrain,
    quality: number,
  ) {
    const want = Math.floor(MIST.count * Math.min(2, quality));
    if (want <= 0) return;
    const mat = new StandardMaterial("lakeMist", scene);
    mat.diffuseTexture = mistTexture(scene);
    mat.useAlphaFromDiffuseTexture = true;
    mat.emissiveColor = Color3.FromHexString(MIST.color);
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.alpha = MIST.alpha;
    this.material = mat;
    const rand = seededRandom(9137);
    const template = CreatePlane("lakeMist", { width: MIST.size, height: MIST.size * MIST.aspect }, scene);
    template.material = mat;
    template.isPickable = false;
    template.billboardMode = Mesh.BILLBOARDMODE_Y;
    for (let i = 0; i < want; i++) {
      const mesh = i === 0 ? template : template.clone(`lakeMist${i}`);
      this.banks.push({ mesh, ox: rand() * MIST.tile, oz: rand() * MIST.tile, dir: rand() * Math.PI * 2, phase: rand() * 10 });
    }
  }

  /** 毎フレーム呼ぶ。weight は今の湖らしさ（0〜1）、px・pz はプレイヤーの位置 */
  update(dt: number, weight: number, px: number, pz: number): void {
    if (!this.material) return;
    const show = weight > 0.02;
    if (show !== this.shown) {
      this.shown = show;
      for (const b of this.banks) b.mesh.setEnabled(show);
    }
    if (!show) return;
    this.time += dt;
    const t = MIST.tile;
    for (const b of this.banks) {
      // ゆっくり漂いながら、プレイヤーのまわりの tile の中に置く
      const drift = this.time * MIST.drift + Math.sin(this.time * 0.05 + b.phase) * 10;
      const wx = b.ox + Math.cos(b.dir) * drift;
      const wz = b.oz + Math.sin(b.dir) * drift;
      const x = px - t / 2 + wrap(wx - px + t / 2, t);
      const z = pz - t / 2 + wrap(wz - pz + t / 2, t);
      b.mesh.position.set(x, Math.max(LAKE_LEVEL, this.terrain.standHeight(x, z)) + MIST.height, z);
      // tile の端（巡らせる所）・プレイヤーのすぐ近く（画面をおおわないように）・湖らしさの低い所ではうすくする
      const fade = Math.min(1, 2 * (1 - Math.max(Math.abs(x - px), Math.abs(z - pz)) / (t / 2)));
      const near = Math.min(1, Math.max(0, (Math.hypot(x - px, z - pz) - MIST.nearClear) / MIST.nearClear));
      b.mesh.visibility = Math.max(0, fade) * near * lakeWeight(x, z) * weight;
    }
  }
}
