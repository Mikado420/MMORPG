import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { GORGE_ENEMY_LOOK as L } from "./gorge/gorgeConfig";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { bakeTemplate, paint } from "./modelKit";

// 霧の渓谷の、空を飛ぶ3体の見た目（ミストフライ・ミストフェアリー・ミストドラゴン）。足元が y=0、前が +z。
// 浮かぶ高さと羽ばたきは、見た目の動き（gorgeEnemyAnim.ts）で足す

/** ミストフェアリーの大きさの倍率 */
const FAIRY_SIZE = 1.4;

/** 平らな板（翼膜・翼の骨）。rz で傾ける */
function plate(scene: Scene, color: string, w: number, d: number, x: number, y: number, z: number, rz = 0, ry = 0, h = 0.05): Mesh {
  const m = paint(CreateBox(`gp-${color}`, { width: w, height: h, depth: d }, scene), color);
  m.position.set(x, y, z);
  m.rotation.set(0, ry, rz);
  return m;
}

/** コウモリの翼：根元から外へ、膜が2段（外側は下がる）。骨を前のふちに通す。side は左右、k は大きさ */
function batWing(scene: Scene, c: { membrane: string; bone: string }, side: number, k: number, y: number, span = 1): Mesh[] {
  const inner = 0.8 * k * span;
  const outer = 0.9 * k * span;
  return [
    plate(scene, c.membrane, inner, 0.85 * k, side * inner * 0.5, y, -0.1 * k, side * 0.18),
    plate(scene, c.membrane, outer, 0.6 * k, side * (inner + outer * 0.46), y - 0.2 * k, -0.3 * k, side * -0.35),
    plate(scene, c.bone, inner, 0.06 * k, side * inner * 0.5, y + 0.03, 0.3 * k, side * 0.18, 0, 0.07 * k),
    plate(scene, c.bone, outer, 0.06 * k, side * (inner + outer * 0.46), y - 0.17 * k, 0.04 * k, side * -0.35, 0, 0.07 * k),
  ];
}

/** ミストフライ：灰色がかった大きなコウモリ。薄い翼膜、小さな赤い目、大きな耳 */
export function buildMistEagle(scene: Scene): Mesh {
  const c = L.eagle;
  const k = 1.15;
  const parts = [
    sphere(scene, c.body, 0.62 * k, 0, 0.9 * k, 0, 0.8, 0.85, 1.35),
    sphere(scene, c.body, 0.42 * k, 0, 1.05 * k, 0.55 * k),
    ...[-1, 1].flatMap((s) => [
      cone(scene, c.ear, 0.55 * k, 0.2 * k, s * 0.17 * k, 1.38 * k, 0.5 * k, -0.15, s * 0.22),
      sphere(scene, c.eye, 0.07 * k, s * 0.1 * k, 1.1 * k, 0.8 * k),
      ...batWing(scene, c, s, k, 1.0 * k),
      leg(scene, c.claw, 0.3 * k, 0.05 * k, s * 0.1 * k, -0.1 * k),
    ]),
    cone(scene, c.bone, 0.18 * k, 0.12 * k, 0, 0.98 * k, 0.8 * k, Math.PI / 2, 0),
    cone(scene, c.membrane, 0.5 * k, 0.3 * k, 0, 0.78 * k, -0.6 * k, -Math.PI / 2 - 0.4, 0),
  ];
  return bakeTemplate(scene, "mistFlyTemplate", parts);
}

/** ミストフェアリー：白く半透明の、霧でできた小さな妖精。羽は霧の薄い膜で、まわりに霧の粒がただよう */
export function buildHarpy(scene: Scene): Mesh {
  const c = L.harpy;
  const parts = [
    cone(scene, c.body, 0.9, 0.7, 0, 0.85, 0, Math.PI, 0),
    sphere(scene, c.body, 0.5, 0, 1.0, 0, 0.9, 1.1, 0.9),
    sphere(scene, c.skin, 0.4, 0, 1.45, 0.03),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, c.eye, 0.07, s * 0.09, 1.47, 0.17),
      plate(scene, c.wing, 0.9, 0.6, s * 0.6, 1.2, -0.18, s * 0.5, s * 0.3, 0.03),
      plate(scene, c.wing, 0.6, 0.4, s * 0.45, 0.88, -0.22, s * -0.4, s * 0.3, 0.03),
    ]),
    ...[[0.5, 1.1, 0.4], [-0.55, 0.7, 0.3], [0.3, 0.4, -0.45], [-0.4, 1.6, -0.3], [0.1, 0.25, 0.5]].map(([x, y, z]) => sphere(scene, c.dust, 0.14, x!, y!, z!)),
  ];
  // 小さな妖精でも遠くから見えるよう、ひとまわり大きく作る
  for (const m of parts) {
    m.position.scaleInPlace(FAIRY_SIZE);
    m.scaling.scaleInPlace(FAIRY_SIZE);
  }
  const mesh = bakeTemplate(scene, "mistFairyTemplate", parts, 0.25);
  // 半透明の材質（共有の材質を複製して、霧のように薄くする）
  const mat = (mesh.material as StandardMaterial).clone("mistFairyMat");
  mat.alpha = c.alpha;
  mesh.material = mat;
  return mesh;
}

/** ミストドラゴン：灰青色のうろこの翼竜。前脚が翼で、翼膜のふちから霧がこぼれる。長い尾と、頭に角 */
export function buildMistLord(scene: Scene): Mesh {
  const c = L.lord;
  const k = 2.0;
  const parts = [
    sphere(scene, c.scale, 0.9 * k, 0, 0.95 * k, 0, 0.75, 0.8, 1.7),
    sphere(scene, c.belly, 0.7 * k, 0, 0.82 * k, 0.1 * k, 0.7, 0.55, 1.5),
    cone(scene, c.scale, 0.8 * k, 0.3 * k, 0, 1.25 * k, 0.75 * k, Math.PI / 2 - 0.9, 0),
    sphere(scene, c.scale, 0.38 * k, 0, 1.55 * k, 1.1 * k, 0.9, 0.85, 1.3),
    cone(scene, c.scale, 0.3 * k, 0.16 * k, 0, 1.48 * k, 1.42 * k, Math.PI / 2 + 0.2, 0),
    ...[0.62, 0.34, 0.12].map((r, i) => cone(scene, c.scale, (0.55 + i * 0.15) * k, r * k, 0, (0.85 - i * 0.12) * k, (-0.85 - i * 0.55) * k, -Math.PI / 2 - 0.05, 0)),
    cone(scene, c.horn, 0.26 * k, 0.09 * k, 0, 0.8 * k, -2.55 * k, -Math.PI / 2, 0),
    ...[-1, 1].flatMap((s) => [
      cone(scene, c.horn, 0.5 * k, 0.1 * k, s * 0.13 * k, 1.82 * k, 0.98 * k, -0.9, s * 0.2),
      sphere(scene, c.eye, 0.07 * k, s * 0.12 * k, 1.6 * k, 1.28 * k),
      ...batWing(scene, c, s, k, 1.25 * k, 1.1),
      // 翼膜のふちからこぼれる霧
      sphere(scene, c.mist, 0.22 * k, s * 1.9 * k, 0.75 * k, -0.35 * k),
      sphere(scene, c.mist, 0.16 * k, s * 2.7 * k, 0.55 * k, -0.5 * k),
      leg(scene, c.bone, 0.5 * k, 0.1 * k, s * 0.3 * k, -0.2 * k),
    ]),
  ];
  return bakeTemplate(scene, "mistDragonTemplate", parts, 0.1);
}
