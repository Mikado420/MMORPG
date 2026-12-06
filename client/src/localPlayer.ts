import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  PLAYER_HEIGHT,
  SIM_DT,
  SPAWN_X,
  SPAWN_Z,
  copyMoveState,
  createMoveState,
  isWalkable,
  moveDirection,
  stepMovement,
  type PlayerInput,
  type PlayerStateView,
} from "@mmorpg/shared";
import type { InputState } from "./input";
import { createPlayerColors, createPlayerMesh, lerpAngle } from "./playerMesh";
import { NET_VIEW } from "./sceneConfig";
import type { Terrain } from "./terrain/terrain";

/**
 * 自分のキャラ。
 * 入力をすぐ自分の画面に反映し（予測）、同じ入力をサーバーへ送る。
 * サーバーの結果が届いたら、その位置からまだ届いていない入力をやり直す（補正）。
 */
export class LocalPlayer {
  readonly mesh: Mesh;
  /** 今の計算結果と、1回前の計算結果（表示はこの間を補う） */
  private cur = createMoveState(SPAWN_X, SPAWN_Z);
  private prev = createMoveState(SPAWN_X, SPAWN_Z);
  private accumulator = 0;
  private seq = 0;
  /** 送ったが、まだサーバーの結果に含まれていない入力 */
  private pending: PlayerInput[] = [];
  /** 補正で生じたずれ。少しずつ 0 に戻して、ワープに見えないようにする */
  private offsetX = 0;
  private offsetZ = 0;

  /** 入れない場所の判定（server と同じ式） */
  private walkable = (x: number, z: number): boolean => isWalkable(this.terrain.heights, x, z);

  constructor(scene: Scene, private terrain: Terrain) {
    const colors = createPlayerColors(scene, "self", "#E8B84A", "#C0392B");
    this.mesh = createPlayerMesh(scene, "player", colors);
  }

  /** 足元の位置（表示上） */
  get position() {
    return this.mesh.position;
  }

  /**
   * 毎フレーム呼ぶ。決まった間隔（SIM_DT）ごとに移動を計算する。
   * send があれば、計算に使った入力をサーバーへ送る。
   */
  update(dt: number, input: InputState, cameraAlpha: number, send: ((i: PlayerInput) => void) | null): void {
    this.accumulator += dt;
    while (this.accumulator >= SIM_DT) {
      this.accumulator -= SIM_DT;
      copyMoveState(this.cur, this.prev);
      const dir = moveDirection(input.forward, input.right, cameraAlpha);
      const cmd: PlayerInput = { seq: ++this.seq, mx: dir.x, mz: dir.z, dodge: input.consumeDodge() };
      stepMovement(this.cur, cmd, SIM_DT, this.walkable);
      if (send) {
        this.pending.push(cmd);
        send(cmd);
      }
    }
    if (!send) this.pending.length = 0;

    const decay = Math.exp(-NET_VIEW.correctionSharpness * dt);
    this.offsetX *= decay;
    this.offsetZ *= decay;

    const a = this.accumulator / SIM_DT;
    this.mesh.position.x = this.prev.x + (this.cur.x - this.prev.x) * a + this.offsetX;
    this.mesh.position.z = this.prev.z + (this.cur.z - this.prev.z) * a + this.offsetZ;
    // 地面の高さに沿って歩く（足元の高さ＋カプセルの半分）
    this.mesh.position.y = this.terrain.standHeight(this.mesh.position.x, this.mesh.position.z) + PLAYER_HEIGHT / 2;
    this.mesh.rotation.y = lerpAngle(this.prev.facing, this.cur.facing, a);
  }

  /** サーバーから自分の状態が届いたら呼ぶ */
  reconcile(server: PlayerStateView): void {
    const ack = server.lastSeq ?? 0;
    while (this.pending.length > 0 && this.pending[0]!.seq <= ack) this.pending.shift();

    const oldX = this.cur.x;
    const oldZ = this.cur.z;
    copyMoveState(server, this.cur);
    for (const cmd of this.pending) stepMovement(this.cur, cmd, SIM_DT, this.walkable);

    const dx = oldX - this.cur.x;
    const dz = oldZ - this.cur.z;
    if (Math.hypot(dx, dz) > NET_VIEW.snapDistance) {
      // 大きくずれたら一気に直す（最初の入室など）
      this.offsetX = 0;
      this.offsetZ = 0;
      copyMoveState(this.cur, this.prev);
      return;
    }
    // 見た目の位置が変わらないよう、ずれを offset に移す
    this.offsetX += dx;
    this.offsetZ += dz;
    this.prev.x -= dx;
    this.prev.z -= dz;
  }
}
