import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { PLAYER_HEIGHT, PLAYER_RADIUS, type JobId } from "@mmorpg/shared";
import { JOB_LOOK } from "./sceneConfig";

/** 仮キャラの色（体と、向きの目印） */
export interface PlayerColors {
  body: StandardMaterial;
  nose: StandardMaterial;
}

export function createPlayerColors(scene: Scene, name: string, body: string, nose: string): PlayerColors {
  return { body: flat(scene, `${name}Body`, body), nose: flat(scene, `${name}Nose`, nose) };
}

/** 職業ごとの色（自分は黄色と赤、ほかの人は青と濃い青。魔道士は紫） */
export type JobColors = Record<JobId, PlayerColors>;

export function createJobColors(scene: Scene, name: string, who: "self" | "remote"): JobColors {
  const look = JOB_LOOK[who];
  return {
    swordsman: createPlayerColors(scene, `${name}Sword`, look.swordsman.body, look.swordsman.nose),
    mage: createPlayerColors(scene, `${name}Mage`, look.mage.body, look.mage.nose),
  };
}

/** 職業に合わせて、体の色と、魔道士の杖を切り替える */
export function setPlayerJob(mesh: Mesh, job: JobId, colors: JobColors): void {
  mesh.material = colors[job].body;
  for (const child of mesh.getChildMeshes(true)) {
    if (child.name.endsWith("Nose")) child.material = colors[job].nose;
    if (child.name.endsWith("Staff")) child.setEnabled(job === "mage");
  }
}

/** カプセル形の仮キャラを作る。足元の高さが y=0 になるようにする */
export function createPlayerMesh(scene: Scene, name: string, colors: PlayerColors): Mesh {
  const mesh = CreateCapsule(name, { height: PLAYER_HEIGHT, radius: PLAYER_RADIUS }, scene);
  mesh.material = colors.body;

  // 向きが分かるように、前側に小さな目印をつける
  const nose = CreateBox(`${name}Nose`, { width: 0.3, height: 0.2, depth: 0.4 }, scene);
  nose.parent = mesh;
  nose.position = new Vector3(0, PLAYER_HEIGHT * 0.2, PLAYER_RADIUS);
  nose.material = colors.nose;

  // 魔道士の杖（右手のあたり。職業が魔道士のときだけ見せる）
  const staff = CreateCylinder(`${name}Staff`, { height: 1.7, diameter: 0.08, tessellation: 6 }, scene);
  staff.parent = mesh;
  staff.position = new Vector3(PLAYER_RADIUS + 0.15, -0.05, 0.2);
  staff.material = flat(scene, `${name}StaffWood`, JOB_LOOK.staff);
  const orb = CreateSphere(`${name}StaffOrb`, { diameter: 0.28, segments: 6 }, scene);
  orb.parent = staff;
  orb.position.y = 0.9;
  const orbMat = flat(scene, `${name}StaffOrbMat`, JOB_LOOK.orb);
  orbMat.emissiveColor = Color3.FromHexString(JOB_LOOK.orb);
  orb.material = orbMat;
  for (const m of [staff, orb]) m.isPickable = false;
  staff.setEnabled(false);

  mesh.position.y = PLAYER_HEIGHT / 2;
  return mesh;
}

function flat(scene: Scene, name: string, hex: string): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(hex);
  mat.specularColor = Color3.Black();
  return mat;
}

/** 角度 a から b へ、近い回り方で t だけ進めた角度 */
export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** 倒れているときは横に寝かせ、地面に近づける（位置の高さは、立っているときのものを渡す） */
export function layDown(mesh: Mesh, down: boolean): void {
  mesh.rotation.x = down ? Math.PI / 2 : 0;
  if (down) mesh.position.y -= PLAYER_HEIGHT / 2 - PLAYER_RADIUS;
}
