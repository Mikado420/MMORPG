import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { cone, leg, sphere } from "./hillEnemyMeshes";
import { LAKE_ENEMY_LOOK } from "./lake/lakeConfig";
import { bakeTemplate, paint } from "./modelKit";

// 鏡の湖の敵の見た目（湖ガエル・湖の大ナマズ・水の精）。どれも足元が y=0、前が +z

/** 湖ガエル：平たく大きな体、頭の上の大きな目、折りたたんだ後ろ足と、白い腹 */
export function buildLakeFrog(scene: Scene): Mesh {
  const c = LAKE_ENEMY_LOOK.frog;
  const parts = [
    sphere(scene, c.body, 1.1, 0, 0.42, 0, 1, 0.6, 1.1),
    sphere(scene, c.belly, 0.95, 0, 0.32, 0.12, 0.95, 0.45, 1),
    sphere(scene, c.spot, 0.3, -0.22, 0.66, -0.15, 1, 0.4, 1),
    sphere(scene, c.spot, 0.22, 0.25, 0.64, 0.12, 1, 0.4, 1),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, c.body, 0.34, s * 0.26, 0.74, 0.32),
      sphere(scene, c.eye, 0.2, s * 0.28, 0.8, 0.44),
      sphere(scene, c.pupil, 0.09, s * 0.29, 0.83, 0.53),
      // 後ろ足（折りたたんだ太もも）と前足
      sphere(scene, c.body, 0.5, s * 0.5, 0.25, -0.3, 0.7, 0.55, 1.3),
      sphere(scene, c.belly, 0.22, s * 0.55, 0.06, 0.05, 1.4, 0.4, 1.8),
      leg(scene, c.body, 0.3, 0.12, s * 0.3, 0.45),
    ]),
    sphere(scene, c.mouth, 0.5, 0, 0.42, 0.55, 1.4, 0.15, 0.3),
  ];
  return bakeTemplate(scene, "lakeFrogTemplate", parts);
}

/** 湖の大ナマズ：太く長い体、平たい頭、長いひげ、背びれと尾びれ */
export function buildGiantCatfish(scene: Scene): Mesh {
  const c = LAKE_ENEMY_LOOK.catfish;
  const parts = [
    sphere(scene, c.body, 1.3, 0, 0.6, 0, 1.15, 0.75, 2.1),
    sphere(scene, c.belly, 1.1, 0, 0.42, 0.15, 1.05, 0.45, 1.8),
    sphere(scene, c.body, 1.2, 0, 0.6, 1.05, 1.25, 0.65, 0.9),
    sphere(scene, c.mouth, 0.7, 0, 0.5, 1.48, 1.3, 0.25, 0.4),
    ...[-1, 1].flatMap((s) => [
      sphere(scene, c.eye, 0.14, s * 0.48, 0.78, 1.25),
      // ひげ（口の両わきから前へ垂れる）
      cone(scene, c.whisker, 1.3, 0.07, s * 0.62, 0.46, 1.75, 1.2, s * 0.9),
      cone(scene, c.whisker, 0.8, 0.05, s * 0.35, 0.34, 1.62, 1.8, s * 0.4),
      // 胸びれ
      cone(scene, c.fin, 0.55, 0.3, s * 0.72, 0.35, 0.65, 0.3, s * 1.6),
    ]),
    cone(scene, c.fin, 0.6, 0.5, 0, 1.05, -0.1, -0.4),
    cone(scene, c.fin, 0.9, 0.7, 0, 0.6, -1.65, -1.9),
  ];
  return bakeTemplate(scene, "giantCatfishTemplate", parts);
}

/** 水の精：しずくの形の青い体が宙に浮かび、胸に光る玉と、まわりに水の輪をまとう（自分で光る） */
export function buildWaterSpirit(scene: Scene): Mesh {
  const c = LAKE_ENEMY_LOOK.spirit;
  const ring = paint(CreateTorus("spiritRing", { diameter: 1.15, thickness: 0.05, tessellation: 18 }, scene), c.ring);
  ring.position.y = 0.95;
  ring.rotation.x = 0.35;
  const parts = [
    sphere(scene, c.body, 0.8, 0, 1.0, 0, 1, 1.15, 1),
    cone(scene, c.body, 0.9, 0.7, 0, 0.35, 0, Math.PI),
    sphere(scene, c.head, 0.55, 0, 1.6, 0.02),
    cone(scene, c.head, 0.4, 0.3, 0, 1.92, -0.12, -0.5),
    sphere(scene, c.core, 0.26, 0, 1.05, 0.33),
    ...[-1, 1].flatMap((s) => [sphere(scene, c.eye, 0.1, s * 0.12, 1.64, 0.25), sphere(scene, c.body, 0.22, s * 0.5, 1.15, 0.1, 0.7, 1.4, 0.7)]),
    ring,
  ];
  return bakeTemplate(scene, "waterSpiritTemplate", parts, LAKE_ENEMY_LOOK.spiritGlow);
}
