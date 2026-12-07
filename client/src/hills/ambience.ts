import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import { hillsWeight, lakeWeight } from "@mmorpg/shared";
import { LAKE_AMBIENCE } from "../lake/lakeConfig";
import { SCENE } from "../sceneConfig";
import { HILLS_AMBIENCE } from "./hillsConfig";

/** 区間の雰囲気が切り替わる速さ（大きいほど速い。急に変わらないように） */
const BLEND_SHARPNESS = 1.5;

/** 区間1つぶんの空・霧・光 */
interface Look {
  fog: Color3;
  ground: Color3;
  sun: Color3;
  fogStart: number;
  fogEnd: number;
  sunIntensity: number;
}

function look(c: { fogColor: string; skyLightGround: string; sunColor: string; fogStart: number; fogEnd: number; sunIntensity: number }): Look {
  return {
    fog: Color3.FromHexString(c.fogColor),
    ground: Color3.FromHexString(c.skyLightGround),
    sun: Color3.FromHexString(c.sunColor),
    fogStart: c.fogStart,
    fogEnd: c.fogEnd,
    sunIntensity: c.sunIntensity,
  };
}

/** 草原から混ぜていく区間（重なる所はないので、順に混ぜればよい） */
const ZONES: ReadonlyArray<{ weight: (x: number, z: number) => number; look: Look }> = [
  { weight: hillsWeight, look: look(HILLS_AMBIENCE) },
  { weight: lakeWeight, look: look(LAKE_AMBIENCE) },
];

/**
 * 空・霧・光を、プレイヤーのいる区間（草原・風車の丘・鏡の湖）に合わせてなめらかに混ぜる。
 * 境目には幅があり（hillsWeight・lakeWeight）、さらに時間でもゆっくり追いかけるので、急には変わらない
 */
export class Ambience {
  private weights: number[] = ZONES.map(() => -1);
  private meadow = look(SCENE);
  private cur: Look = look(SCENE);

  private hemi: HemisphericLight;
  private sun: DirectionalLight;

  /** scene には、createEmptyScene が作った光（hemi・sun）があること */
  constructor(private scene: Scene) {
    this.hemi = scene.getLightByName("hemi") as HemisphericLight;
    this.sun = scene.getLightByName("sun") as DirectionalLight;
  }

  /** 今の湖らしさ（時間で追いかけたあとの値。朝霧の濃さに使う） */
  get lake(): number {
    return Math.max(0, this.weights[1]!);
  }

  /** 毎フレーム呼ぶ（x, z はプレイヤーの位置） */
  update(dt: number, x: number, z: number): void {
    let changed = false;
    ZONES.forEach((zone, i) => {
      const goal = zone.weight(x, z);
      const prev = this.weights[i]!;
      const w = prev < 0 ? goal : prev + (goal - prev) * Math.min(1, dt * BLEND_SHARPNESS);
      if (Math.abs(w - prev) < 1e-4) return;
      this.weights[i] = w;
      changed = true;
    });
    if (!changed) return;
    const c = this.cur;
    const m = this.meadow;
    c.fog.copyFrom(m.fog);
    c.ground.copyFrom(m.ground);
    c.sun.copyFrom(m.sun);
    c.fogStart = m.fogStart;
    c.fogEnd = m.fogEnd;
    c.sunIntensity = m.sunIntensity;
    ZONES.forEach((zone, i) => {
      const w = this.weights[i]!;
      if (w <= 0) return;
      const l = zone.look;
      Color3.LerpToRef(c.fog, l.fog, w, c.fog);
      Color3.LerpToRef(c.ground, l.ground, w, c.ground);
      Color3.LerpToRef(c.sun, l.sun, w, c.sun);
      c.fogStart += (l.fogStart - c.fogStart) * w;
      c.fogEnd += (l.fogEnd - c.fogEnd) * w;
      c.sunIntensity += (l.sunIntensity - c.sunIntensity) * w;
    });
    const s = this.scene;
    s.fogColor.copyFrom(c.fog);
    s.clearColor = Color4.FromColor3(c.fog, 1);
    s.fogStart = c.fogStart;
    s.fogEnd = c.fogEnd;
    this.hemi.groundColor.copyFrom(c.ground);
    this.sun.diffuse.copyFrom(c.sun);
    this.sun.intensity = c.sunIntensity;
  }
}
