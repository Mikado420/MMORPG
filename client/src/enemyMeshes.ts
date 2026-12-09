import { Color4 } from "@babylonjs/core/Maths/math.color";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, type EnemyKind } from "@mmorpg/shared";
import { castShadow } from "./lighting/shadows";
import { bakeTemplate, paint } from "./modelKit";
import { buildBoar, buildBoarKing, buildGoblin, buildWildDog } from "./hillEnemyMeshes";
import { buildGoblinArcher, buildGoblinChief, buildGoblinShaman } from "./caveEnemyMeshes";
import { buildGiantCatfish, buildLakeFrog, buildWaterSpirit } from "./lakeEnemyMeshes";
import { buildRuinGolem, buildRuinGuardian } from "./ruinEnemyMeshes";
import { buildForestWolf, buildPoisonShroom, buildTreant } from "./forestEnemyMeshes";
import { buildKingClone, buildMushroomKing } from "./rootEnemyMeshes";
import { buildMossGuardian } from "./sanctuaryEnemyMeshes";
import { buildForestGuardian, buildForestSpirit } from "./guardianEnemyMeshes";
import { buildCrystalSlime, buildRockLizard } from "./gorgeEnemyMeshes";
import { buildHarpy, buildMistEagle, buildMistLord } from "./gorgeFlyerMeshes";
import { buildMischiefFairy, buildShipwreckGhost, buildSkeletonSoldier, buildWalkingScarecrow } from "./nightEnemyMeshes";
import { createScarecrowMesh } from "./scarecrowMesh";
import { FLASH_KIND, enableFlash } from "./fx/enemyHitFx";
import { ENEMY_LOOK } from "./sceneConfig";

/** 種類ごとの元の形（scene ごとに1回だけ作る） */
const templates = new WeakMap<Scene, Map<EnemyKind, Mesh>>();

/** 草原スライム：つぶれた丸い体に、目が2つ。足元が y=0、前が +z */
function buildSlime(scene: Scene): Mesh {
  const c = ENEMY_LOOK.slime;
  const r = ENEMY_DEFS.slime.radius;
  const body = paint(CreateSphere("slimeBody", { diameter: r * 2, segments: 10 }, scene), c.body);
  body.scaling.y = 0.75;
  body.position.y = r * 0.75;
  const shine = paint(CreateSphere("slimeShine", { diameter: 0.22, segments: 6 }, scene), c.shine);
  shine.scaling.y = 0.5;
  shine.position.set(-0.18, r * 1.3, 0.18);
  const eyes = [-1, 1].map((s) => {
    const eye = paint(CreateSphere("slimeEye", { diameter: 0.13, segments: 6 }, scene), c.eye);
    eye.position.set(s * 0.17, r * 0.85, r * 0.86);
    return eye;
  });
  return bakeTemplate(scene, "slimeTemplate", [body, shine, ...eyes]);
}

/** アルミラ：丸い体と頭、長い耳、額の角、白い尾 */
function buildRabbit(scene: Scene): Mesh {
  const c = ENEMY_LOOK.rabbit;
  const body = paint(CreateSphere("rabbitBody", { diameter: 0.8, segments: 8 }, scene), c.body);
  body.scaling.set(0.85, 0.8, 1.1);
  body.position.y = 0.38;
  const head = paint(CreateSphere("rabbitHead", { diameter: 0.5, segments: 8 }, scene), c.body);
  head.position.set(0, 0.7, 0.36);
  const ears = [-1, 1].map((s) => {
    const ear = paint(CreateCylinder("rabbitEar", { height: 0.45, diameterTop: 0.06, diameterBottom: 0.12, tessellation: 6 }, scene), c.ear);
    ear.position.set(s * 0.1, 1.05, 0.26);
    ear.rotation.set(-0.35, 0, s * 0.15);
    return ear;
  });
  const horn = paint(CreateCylinder("rabbitHorn", { height: 0.42, diameterTop: 0, diameterBottom: 0.13, tessellation: 6 }, scene), c.horn);
  horn.position.set(0, 0.92, 0.6);
  horn.rotation.x = 0.9;
  const eyes = [-1, 1].map((s) => {
    const eye = paint(CreateSphere("rabbitEye", { diameter: 0.08, segments: 4 }, scene), c.eye);
    eye.position.set(s * 0.15, 0.76, 0.56);
    return eye;
  });
  const tail = paint(CreateSphere("rabbitTail", { diameter: 0.2, segments: 4 }, scene), c.tail);
  tail.position.set(0, 0.45, -0.45);
  return bakeTemplate(scene, "rabbitTemplate", [body, head, ...ears, horn, ...eyes, tail]);
}

/** 種類ごとの元の形の作り方（かかしは別） */
const BUILDERS: Record<Exclude<EnemyKind, "scarecrow">, (scene: Scene) => Mesh> = {
  slime: buildSlime,
  rabbit: buildRabbit,
  wild_dog: buildWildDog,
  boar: buildBoar,
  goblin: buildGoblin,
  boar_king: buildBoarKing,
  goblin_archer: buildGoblinArcher,
  goblin_shaman: buildGoblinShaman,
  goblin_chief: buildGoblinChief,
  lake_frog: buildLakeFrog,
  giant_catfish: buildGiantCatfish,
  water_spirit: buildWaterSpirit,
  ruin_golem: buildRuinGolem,
  ruin_guardian: buildRuinGuardian,
  forest_wolf: buildForestWolf,
  poison_shroom: buildPoisonShroom,
  treant: buildTreant,
  mushroom_king: buildMushroomKing,
  king_clone: buildKingClone,
  mist_eagle: buildMistEagle,
  rock_lizard: buildRockLizard,
  harpy: buildHarpy,
  crystal_slime: buildCrystalSlime,
  mist_lord: buildMistLord,
  moss_guardian: buildMossGuardian,
  forest_guardian: buildForestGuardian,
  forest_spirit: buildForestSpirit,
  shipwreck_ghost: buildShipwreckGhost,
  walking_scarecrow: buildWalkingScarecrow,
  mischief_fairy: buildMischiefFairy,
  skeleton_soldier: buildSkeletonSoldier,
};

/** 敵の見た目を1体ぶん作る。足元が y=0、前が +z になる */
export function createEnemyMesh(scene: Scene, kind: EnemyKind, name: string): AbstractMesh {
  if (kind === "scarecrow") return createScarecrowMesh(scene, name);
  let perScene = templates.get(scene);
  if (!perScene) {
    perScene = new Map();
    templates.set(scene, perScene);
  }
  let template = perScene.get(kind);
  if (!template) {
    template = BUILDERS[kind](scene);
    enableFlash(template);
    perScene.set(kind, template);
  }
  const mesh = template.createInstance(name);
  // 光らせる色（enableFlash）の初めの値。決めておかないと 0（真っ黒）で描かれる
  mesh.instancedBuffers[FLASH_KIND] = new Color4(1, 1, 1, 1);
  mesh.isPickable = false;
  castShadow(mesh);
  return mesh;
}
