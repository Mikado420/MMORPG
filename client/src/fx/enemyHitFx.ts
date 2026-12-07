import { Color4 } from "@babylonjs/core/Maths/math.color";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { HIT_FX } from "./fxConfig";

/** 敵が攻撃を受けたときの反応（白く光る・のけぞる）の状態 */
export interface HitReact {
  /** 光っている残り時間（秒） */
  flash: number;
  /** のけぞりの残り時間（秒）と、押される向き（長さ1） */
  knock: number;
  kx: number;
  kz: number;
  /** 光らせる対象（インスタンスだけ） */
  parts: InstancedMesh[] | null;
}

export function newHitReact(): HitReact {
  return { flash: 0, knock: 0, kx: 0, kz: 0, parts: null };
}

/**
 * 敵の元の形で、インスタンスごとに色を変えられるようにする（敵の元の形を作ったときに1回呼ぶ）。
 * 名前は「instanceColor」（頂点の色に掛ける）。「color」にすると頂点の色そのものと置き換わり、敵が1色（初めは黒）になる
 */
export function enableFlash(template: Mesh): void {
  template.registerInstancedBuffer(FLASH_KIND, 4);
}

/** インスタンスごとの色の名前と、ふだんの色（白＝頂点の色のまま） */
export const FLASH_KIND = "instanceColor";

/** 攻撃を受けた。(dirX, dirZ) は押される向き（攻撃してきた側から敵へ） */
export function startHitReact(r: HitReact, dirX: number, dirZ: number): void {
  const len = Math.hypot(dirX, dirZ) || 1;
  r.flash = HIT_FX.flashSec;
  r.knock = HIT_FX.knockSec;
  r.kx = dirX / len;
  r.kz = dirZ / len;
}

const WHITE = new Color4(HIT_FX.flashBoost, HIT_FX.flashBoost, HIT_FX.flashBoost, 1);
const NORMAL = new Color4(1, 1, 1, 1);

function setColor(r: HitReact, mesh: AbstractMesh, color: Color4): void {
  if (!r.parts) {
    r.parts = [mesh, ...mesh.getChildMeshes()].filter((m): m is InstancedMesh => m instanceof InstancedMesh);
  }
  for (const p of r.parts) p.instancedBuffers[FLASH_KIND] = color;
}

/**
 * 敵の位置と傾きが決まったあとに呼ぶ。のけぞり（押されて、後ろへ傾く）と、白い光を重ねる。
 * facing は敵の向き
 */
export function applyHitReact(r: HitReact, mesh: AbstractMesh, facing: number, dt: number): void {
  if (r.knock > 0) {
    r.knock = Math.max(0, r.knock - dt);
    const t = r.knock / HIT_FX.knockSec;
    // 勢いよく押されて、ゆっくり戻る
    const push = Math.sin(t * Math.PI) * HIT_FX.knockDistance;
    mesh.position.x += r.kx * push;
    mesh.position.z += r.kz * push;
    // 向いている側から押されたなら後ろへ、背中側から押されたなら前へ傾く
    const along = r.kx * Math.sin(facing) + r.kz * Math.cos(facing);
    mesh.rotation.x += along * Math.sin(t * Math.PI) * HIT_FX.knockLean;
  }
  if (r.flash > 0) {
    r.flash = Math.max(0, r.flash - dt);
    setColor(r, mesh, r.flash > 0 ? WHITE : NORMAL);
  }
}
