import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  DODGE_COOLDOWN,
  DODGE_DISTANCE,
  DODGE_DURATION,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  PLAYER_WALK_SPEED,
  moveDirection,
} from "@mmorpg/shared";
import type { InputState } from "./input";

/** 仮のカプセル形キャラ。移動と回避を担当する */
export class Player {
  readonly mesh: Mesh;
  private dodgeTimeLeft = 0;
  private dodgeCooldownLeft = 0;
  private dodgeDir = { x: 0, z: 1 };
  private facing = 0;

  constructor(scene: Scene) {
    this.mesh = CreateCapsule(
      "player",
      { height: PLAYER_HEIGHT, radius: PLAYER_RADIUS },
      scene,
    );
    const mat = new StandardMaterial("playerMat", scene);
    mat.diffuseColor = Color3.FromHexString("#E8B84A");
    mat.specularColor = Color3.Black();
    this.mesh.material = mat;

    // 向きが分かるように、前側に小さな目印をつける
    const nose = CreateBox("playerNose", { width: 0.3, height: 0.2, depth: 0.4 }, scene);
    nose.parent = this.mesh;
    nose.position = new Vector3(0, PLAYER_HEIGHT * 0.2, PLAYER_RADIUS);
    const noseMat = new StandardMaterial("playerNoseMat", scene);
    noseMat.diffuseColor = Color3.FromHexString("#C0392B");
    noseMat.specularColor = Color3.Black();
    nose.material = noseMat;

    // カプセルの中心が高さの半分になるよう、足元を y=0 に合わせる
    this.mesh.position.y = PLAYER_HEIGHT / 2;
  }

  /** 足元の位置 */
  get position(): Vector3 {
    return this.mesh.position;
  }

  update(dt: number, input: InputState, cameraAlpha: number): void {
    this.dodgeCooldownLeft = Math.max(0, this.dodgeCooldownLeft - dt);
    const dir = moveDirection(input.forward, input.right, cameraAlpha);
    const moving = dir.x !== 0 || dir.z !== 0;

    if (input.consumeDodge() && this.dodgeTimeLeft <= 0 && this.dodgeCooldownLeft <= 0) {
      // 入力中ならその向きへ。そうでなければ今向いている方向へ
      this.dodgeDir = moving ? dir : { x: Math.sin(this.facing), z: Math.cos(this.facing) };
      this.dodgeTimeLeft = DODGE_DURATION;
      this.dodgeCooldownLeft = DODGE_DURATION + DODGE_COOLDOWN;
    }

    let vx: number;
    let vz: number;
    if (this.dodgeTimeLeft > 0) {
      const speed = DODGE_DISTANCE / DODGE_DURATION;
      vx = this.dodgeDir.x * speed;
      vz = this.dodgeDir.z * speed;
      this.dodgeTimeLeft -= dt;
      this.facing = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    } else {
      vx = dir.x * PLAYER_WALK_SPEED;
      vz = dir.z * PLAYER_WALK_SPEED;
      if (moving) this.facing = Math.atan2(dir.x, dir.z);
    }

    this.mesh.position.x += vx * dt;
    this.mesh.position.z += vz * dt;
    this.mesh.rotation.y = this.facing;
  }
}
