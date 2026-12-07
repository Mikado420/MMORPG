import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { cone, sphere } from "./hillEnemyMeshes";
import { bakeTemplate, paint } from "./modelKit";
import { RUIN_ENEMY_LOOK } from "./ruin/ruinConfig";

// 湖底の遺跡の敵の見た目（石兵・遺跡の番人）。どれも足元が y=0、前が +z

/** 角ばった石の部品（幅・高さ・奥行きと、中心の位置。rz は横への傾き） */
function block(scene: Scene, color: string, w: number, h: number, d: number, x: number, y: number, z: number, rz = 0): Mesh {
  const m = paint(CreateBox("ruinBlock", { width: w, height: h, depth: d }, scene), color);
  m.position.set(x, y, z);
  m.rotation.z = rz;
  return m;
}

/** 遺跡の石兵：ずんぐりした石の体、苔むした肩、太い腕と、光る青い目 */
export function buildRuinGolem(scene: Scene): Mesh {
  const c = RUIN_ENEMY_LOOK.golem;
  const parts = [
    ...[-1, 1].flatMap((s) => [
      block(scene, c.dark, 0.42, 0.7, 0.5, s * 0.3, 0.35, 0),
      // 肩と、地面近くまで垂れる太い腕
      block(scene, c.stone, 0.5, 0.45, 0.6, s * 0.72, 1.55, 0),
      block(scene, c.moss, 0.52, 0.12, 0.62, s * 0.72, 1.8, 0),
      block(scene, c.stone, 0.4, 0.95, 0.42, s * 0.78, 0.95, 0.05, s * 0.08),
      block(scene, c.dark, 0.5, 0.35, 0.5, s * 0.8, 0.35, 0.1),
      sphere(scene, c.eye, 0.11, s * 0.13, 2.05, 0.3),
    ]),
    block(scene, c.stone, 1.05, 1.0, 0.75, 0, 1.2, 0),
    block(scene, c.dark, 0.9, 0.3, 0.65, 0, 0.72, 0),
    block(scene, c.stone, 0.55, 0.45, 0.5, 0, 2.0, 0.05),
    block(scene, c.moss, 0.6, 0.1, 0.55, 0, 2.27, 0.05),
  ];
  return bakeTemplate(scene, "ruinGolemTemplate", parts);
}

/**
 * 遺跡の番人：大きな石像。金の縁取りの胸当て、ひとつ目の頭、背中に埋め込まれた光る核（弱点）。
 * 構え・光線・すきの光は client/src/ruin/guardianFx.ts で重ねる
 */
export function buildRuinGuardian(scene: Scene): Mesh {
  const c = RUIN_ENEMY_LOOK.guardian;
  const parts = [
    ...[-1, 1].flatMap((s) => [
      block(scene, c.dark, 0.6, 1.1, 0.7, s * 0.5, 0.55, 0),
      block(scene, c.stone, 0.75, 0.6, 0.8, s * 1.15, 2.45, 0),
      block(scene, c.gold, 0.78, 0.1, 0.84, s * 1.15, 2.78, 0),
      block(scene, c.stone, 0.5, 1.3, 0.55, s * 1.25, 1.55, 0.1, s * 0.06),
      block(scene, c.dark, 0.6, 0.45, 0.6, s * 1.3, 0.75, 0.15),
      cone(scene, c.gold, 0.5, 0.22, s * 0.3, 3.55, 0, 0, s * 0.5),
    ]),
    block(scene, c.stone, 1.7, 1.5, 1.0, 0, 1.85, 0),
    block(scene, c.gold, 1.2, 0.7, 0.1, 0, 2.0, 0.52),
    block(scene, c.dark, 1.4, 0.35, 0.9, 0, 1.0, 0),
    block(scene, c.stone, 0.8, 0.75, 0.75, 0, 3.0, 0.05),
    sphere(scene, c.eye, 0.32, 0, 3.05, 0.42),
    // 背中の核（いつも見えている。すきのあいだだけ光る）
    sphere(scene, c.core, 0.55, 0, 1.95, -0.5, 1, 1, 0.6),
  ];
  return bakeTemplate(scene, "ruinGuardianTemplate", parts);
}
