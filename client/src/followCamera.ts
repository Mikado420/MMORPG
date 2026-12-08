import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { Ground } from "./ground";
import type { InputState } from "./input";
import { CAMERA } from "./sceneConfig";

/** キャラを追いかける三人称カメラ。回転は InputState のドラッグで行う */
export class FollowCamera {
  readonly camera: ArcRotateCamera;
  /** 地面にめり込まないときのカメラの距離 */
  private distance: number;
  /** 注視点の高さ（キャラの足元から） */
  private targetHeight: number;

  /**
   * view で、最初の見下ろす角度と距離を変えられる（洞窟の中は低い天井に合わせて近く）。
   * ground を渡すと、カメラが坂や崖の地面にめり込むときはキャラに近づける
   */
  constructor(
    scene: Scene,
    start: Vector3,
    view?: { beta: number; distance: number; targetHeight?: number },
    private ground?: Ground,
  ) {
    this.distance = view?.distance ?? CAMERA.distance;
    this.targetHeight = view?.targetHeight ?? CAMERA.targetHeight;
    this.camera = new ArcRotateCamera(
      "camera",
      -Math.PI / 2,
      view?.beta ?? CAMERA.beta,
      view?.distance ?? CAMERA.distance,
      start.add(new Vector3(0, this.targetHeight, 0)),
      scene,
    );
    // 操作は自前で行うので、Babylon 標準の操作は付けない
    this.camera.inputs.clear();
    this.camera.fov = CAMERA.fov;
  }

  /** 画面の揺れ（m）。強い攻撃のとき、見た目だけずらす（追いかける位置には影響しない） */
  setShake(x: number, y: number): void {
    this.camera.targetScreenOffset.set(x, y);
  }

  get alpha(): number {
    return this.camera.alpha;
  }

  update(dt: number, input: InputState, followPos: Vector3, dashing = false): void {
    const fovGoal = dashing ? CAMERA.dashFov : CAMERA.fov;
    this.camera.fov += (fovGoal - this.camera.fov) * (1 - Math.exp(-CAMERA.fovSharpness * dt));
    const drag = input.consumeDrag();
    this.camera.alpha -= drag.x * CAMERA.rotateSpeed;
    this.camera.beta = Math.min(
      CAMERA.maxBeta,
      Math.max(CAMERA.minBeta, this.camera.beta - drag.y * CAMERA.rotateSpeed),
    );

    const goal = new Vector3(followPos.x, followPos.y + this.targetHeight, followPos.z);
    const t = 1 - Math.exp(-CAMERA.followSharpness * dt);
    // target に代入すると、Babylon はカメラの位置を動かさずに距離と角度を計算し直してしまう
    // （キャラから離れていく）。距離と角度はそのままにして、カメラごと動かす
    this.camera.setTarget(Vector3.Lerp(this.camera.target, goal, t), false, false, true);
    if (this.ground) this.avoidGround(this.ground, dt);
  }

  /** キャラからカメラへ向かう線の上で、地面より下になる所や、王都の建物の中になる所があれば、その手前まで近づける（離れるときはゆっくり戻す） */
  private avoidGround(ground: Ground, dt: number): void {
    const cam = this.camera;
    const sb = Math.sin(cam.beta);
    const dx = Math.cos(cam.alpha) * sb;
    const dy = Math.cos(cam.beta);
    const dz = Math.sin(cam.alpha) * sb;
    const { x, y, z } = cam.target;
    const steps = CAMERA.groundSteps;
    let want = this.distance;
    for (let k = 1; k <= steps; k++) {
      const d = (this.distance * k) / steps;
      const px = x + dx * d;
      const pz = z + dz * d;
      const py = y + dy * d;
      if (py < ground.standHeight(px, pz) + CAMERA.groundClearance || ground.viewBlocked?.(px, py, pz)) {
        want = Math.max(CAMERA.minDistance, d - this.distance / steps);
        break;
      }
    }
    cam.radius = want < cam.radius ? want : cam.radius + (want - cam.radius) * (1 - Math.exp(-CAMERA.returnSharpness * dt));
  }
}
