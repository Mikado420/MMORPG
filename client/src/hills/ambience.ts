import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import { hillsWeight } from "@mmorpg/shared";
import { SCENE } from "../sceneConfig";
import { HILLS_AMBIENCE } from "./hillsConfig";

/** 区間の雰囲気が切り替わる速さ（大きいほど速い。急に変わらないように） */
const BLEND_SHARPNESS = 1.5;

/**
 * 空・霧・光を、プレイヤーのいる区間（草原・風車の丘）に合わせてなめらかに混ぜる。
 * 境目には幅があり（hillsWeight）、さらに時間でもゆっくり追いかけるので、急には変わらない
 */
export class Ambience {
  private weight = -1;
  private meadow = {
    fog: Color3.FromHexString(SCENE.fogColor),
    ground: Color3.FromHexString(SCENE.skyLightGround),
    sun: Color3.FromHexString(SCENE.sunColor),
  };
  private hills = {
    fog: Color3.FromHexString(HILLS_AMBIENCE.fogColor),
    ground: Color3.FromHexString(HILLS_AMBIENCE.skyLightGround),
    sun: Color3.FromHexString(HILLS_AMBIENCE.sunColor),
  };
  private fog = new Color3();

  private hemi: HemisphericLight;
  private sun: DirectionalLight;

  /** scene には、createEmptyScene が作った光（hemi・sun）があること */
  constructor(private scene: Scene) {
    this.hemi = scene.getLightByName("hemi") as HemisphericLight;
    this.sun = scene.getLightByName("sun") as DirectionalLight;
  }

  /** 毎フレーム呼ぶ（x, z はプレイヤーの位置） */
  update(dt: number, x: number, z: number): void {
    const goal = hillsWeight(x, z);
    const w = this.weight < 0 ? goal : this.weight + (goal - this.weight) * Math.min(1, dt * BLEND_SHARPNESS);
    if (Math.abs(w - this.weight) < 1e-4) return;
    this.weight = w;
    const s = this.scene;
    Color3.LerpToRef(this.meadow.fog, this.hills.fog, w, this.fog);
    s.fogColor.copyFrom(this.fog);
    s.clearColor = Color4.FromColor3(this.fog, 1);
    s.fogStart = SCENE.fogStart + (HILLS_AMBIENCE.fogStart - SCENE.fogStart) * w;
    s.fogEnd = SCENE.fogEnd + (HILLS_AMBIENCE.fogEnd - SCENE.fogEnd) * w;
    Color3.LerpToRef(this.meadow.ground, this.hills.ground, w, this.hemi.groundColor);
    Color3.LerpToRef(this.meadow.sun, this.hills.sun, w, this.sun.diffuse);
    this.sun.intensity = SCENE.sunIntensity + (HILLS_AMBIENCE.sunIntensity - SCENE.sunIntensity) * w;
  }
}
