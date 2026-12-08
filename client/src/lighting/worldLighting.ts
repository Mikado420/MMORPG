import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { Scene } from "@babylonjs/core/scene";
import type { GraphicsLevel } from "../graphics";
import type { Ambience } from "../hills/ambience";
import { Shadows } from "./shadows";
import { Sky } from "./sky";

/** 外の大陸の空（雲・太陽のにじみ）と影。区間ごとの色は Ambience から受け取る */
export class WorldLighting {
  private sky: Sky;
  private shadows: Shadows;

  /** scene には、createEmptyScene が作った太陽（sun）があること */
  constructor(scene: Scene, level: GraphicsLevel) {
    const sun = scene.getLightByName("sun") as DirectionalLight;
    this.sky = new Sky(scene, sun.direction);
    this.shadows = new Shadows(scene, sun, level);
  }

  /** 毎フレーム呼ぶ（x, y, z はプレイヤーの足元） */
  update(dt: number, x: number, y: number, z: number, ambience: Ambience): void {
    this.sky.update(dt, ambience.skyTop, ambience.horizon, ambience.sunColor, ambience.night);
    this.shadows.update(dt, x, y, z);
  }
}
