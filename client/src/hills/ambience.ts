import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import { forestDepth, forestWeight, gorgeWeight, hillsWeight, lakeWeight, sanctuaryWeight } from "@mmorpg/shared";
import { DEEP_FOREST_AMBIENCE, FOREST_AMBIENCE } from "../forest/forestConfig";
import { BOSS_MIST_AMBIENCE, GORGE_AMBIENCE } from "../gorge/gorgeConfig";
import { LAKE_AMBIENCE } from "../lake/lakeConfig";
import { SANCTUARY_AMBIENCE } from "../sanctuary/sanctuaryConfig";
import { NIGHT_LOOK } from "../daynight/dayConfig";
import { SKY } from "../lighting/lightConfig";
import { SCENE } from "../sceneConfig";
import { HILLS_AMBIENCE } from "./hillsConfig";

/** 区間の雰囲気が切り替わる速さ（大きいほど速い。急に変わらないように） */
const BLEND_SHARPNESS = 1.5;

/** 区間1つぶんの空・霧・光 */
interface Look {
  fog: Color3;
  /** 空の上の色 */
  skyTop: Color3;
  ground: Color3;
  sun: Color3;
  fogStart: number;
  fogEnd: number;
  sunIntensity: number;
  /** 空からの光の強さ（決まっていない区間は草原と同じ） */
  hemiIntensity: number;
}

interface LookConfig {
  fogColor: string;
  skyTop?: string;
  skyLightGround: string;
  sunColor: string;
  fogStart: number;
  fogEnd: number;
  sunIntensity: number;
  skyLightIntensity?: number;
}

function look(c: LookConfig): Look {
  return {
    fog: Color3.FromHexString(c.fogColor),
    skyTop: Color3.FromHexString(c.skyTop ?? SKY.top),
    ground: Color3.FromHexString(c.skyLightGround),
    sun: Color3.FromHexString(c.sunColor),
    fogStart: c.fogStart,
    fogEnd: c.fogEnd,
    sunIntensity: c.sunIntensity,
    hemiIntensity: c.skyLightIntensity ?? SCENE.skyLightIntensity,
  };
}

/** 区間の重み（x, z と、その場所の地面の高さ。boss はミストドラゴンのそばの霧の濃さ 0〜1） */
type ZoneWeight = (x: number, z: number, height: number, boss: number) => number;

/**
 * 草原から混ぜていく区間。順に混ぜるので、重なる所（湖と森の境など）は後ろの区間が勝つ。
 * 森の奥は、森の上にさらに重ねて暗くする
 */
const ZONES: ReadonlyArray<{ weight: ZoneWeight; look: Look }> = [
  { weight: hillsWeight, look: look(HILLS_AMBIENCE) },
  { weight: lakeWeight, look: look(LAKE_AMBIENCE) },
  { weight: forestWeight, look: look(FOREST_AMBIENCE) },
  { weight: forestDepth, look: look(DEEP_FOREST_AMBIENCE) },
  // 霧の渓谷は霧が濃い場所。草原などの霧を弱めたぶん、ここだけ区間の設定で濃くする。ミストドラゴンのそばはさらに濃い
  { weight: gorgeWeight, look: look(GORGE_AMBIENCE) },
  { weight: (_x, _z, _h, boss) => boss, look: look(BOSS_MIST_AMBIENCE) },
  // 守護神の聖域：結界をくぐると、青緑の色合いのやわらかい光に変わる
  { weight: sanctuaryWeight, look: look(SANCTUARY_AMBIENCE) },
];

/**
 * 空・霧・光を、プレイヤーのいる区間（草原・風車の丘・鏡の湖・古樹の森・霧の渓谷・守護神の聖域）に合わせてなめらかに混ぜる。
 * 境目には幅があり（hillsWeight・lakeWeight・forestWeight）、さらに時間でもゆっくり追いかけるので、急には変わらない
 */
export class Ambience {
  private weights: number[] = ZONES.map(() => -1);
  private meadow = look(SCENE);
  private cur: Look = look(SCENE);
  /** ミストドラゴンのそばの霧の濃さ（0〜1。毎フレーム、近くのミストドラゴンまでの距離から決めて入れる） */
  bossMist = 0;
  /** 夜の度合い（0：昼 〜 1：夜。毎フレーム、時刻から決めて入れる） */
  night = 0;
  private appliedNight = -1;
  private nightLook = look({
    fogColor: NIGHT_LOOK.fog,
    skyTop: NIGHT_LOOK.skyTop,
    skyLightGround: NIGHT_LOOK.ground,
    sunColor: NIGHT_LOOK.sun,
    fogStart: SCENE.fogStart,
    fogEnd: SCENE.fogEnd,
    sunIntensity: NIGHT_LOOK.sunIntensity,
    skyLightIntensity: NIGHT_LOOK.hemiIntensity,
  });
  private twilightFog = Color3.FromHexString(NIGHT_LOOK.twilightFog);
  /** 夜の度合いを混ぜたあとの色（空の描画に使う） */
  private shown: Look = look(SCENE);

  private hemi: HemisphericLight;
  private sun: DirectionalLight;

  /** scene には、createEmptyScene が作った光（hemi・sun）があること。heightAt は地面の高さ（森の重みに使う） */
  constructor(
    private scene: Scene,
    private heightAt: (x: number, z: number) => number,
  ) {
    this.hemi = scene.getLightByName("hemi") as HemisphericLight;
    this.sun = scene.getLightByName("sun") as DirectionalLight;
  }

  /** 今の湖らしさ（時間で追いかけたあとの値。朝霧の濃さに使う） */
  get lake(): number {
    return Math.max(0, this.weights[1]!);
  }

  /** 今の空の上の色・地平線（霧）の色・太陽の色（空の描画に使う） */
  get skyTop(): Color3 {
    return this.shown.skyTop;
  }
  get horizon(): Color3 {
    return this.shown.fog;
  }
  get sunColor(): Color3 {
    return this.shown.sun;
  }

  /** 毎フレーム呼ぶ（x, z はプレイヤーの位置） */
  update(dt: number, x: number, z: number): void {
    let changed = false;
    const h = this.heightAt(x, z);
    ZONES.forEach((zone, i) => {
      const goal = zone.weight(x, z, h, this.bossMist);
      const prev = this.weights[i]!;
      const w = prev < 0 ? goal : prev + (goal - prev) * Math.min(1, dt * BLEND_SHARPNESS);
      if (Math.abs(w - prev) < 1e-4) return;
      this.weights[i] = w;
      changed = true;
    });
    const nightChanged = Math.abs(this.night - this.appliedNight) > 1e-3;
    if (!changed && !nightChanged) return;
    this.appliedNight = this.night;
    const c = this.cur;
    const m = this.meadow;
    c.fog.copyFrom(m.fog);
    c.skyTop.copyFrom(m.skyTop);
    c.ground.copyFrom(m.ground);
    c.sun.copyFrom(m.sun);
    c.fogStart = m.fogStart;
    c.fogEnd = m.fogEnd;
    c.sunIntensity = m.sunIntensity;
    c.hemiIntensity = m.hemiIntensity;
    ZONES.forEach((zone, i) => {
      const w = this.weights[i]!;
      if (w <= 0) return;
      const l = zone.look;
      Color3.LerpToRef(c.fog, l.fog, w, c.fog);
      Color3.LerpToRef(c.skyTop, l.skyTop, w, c.skyTop);
      Color3.LerpToRef(c.ground, l.ground, w, c.ground);
      Color3.LerpToRef(c.sun, l.sun, w, c.sun);
      c.fogStart += (l.fogStart - c.fogStart) * w;
      c.fogEnd += (l.fogEnd - c.fogEnd) * w;
      c.sunIntensity += (l.sunIntensity - c.sunIntensity) * w;
      c.hemiIntensity += (l.hemiIntensity - c.hemiIntensity) * w;
    });
    // 夜（と朝・夕方の暖かい色）を混ぜる
    const n = this.night * NIGHT_LOOK.strength;
    const o = this.shown;
    const nl = this.nightLook;
    Color3.LerpToRef(c.fog, nl.fog, n, o.fog);
    const twilight = 1 - Math.abs(2 * this.night - 1);
    Color3.LerpToRef(o.fog, this.twilightFog, twilight * NIGHT_LOOK.twilightStrength, o.fog);
    Color3.LerpToRef(c.skyTop, nl.skyTop, n, o.skyTop);
    Color3.LerpToRef(c.ground, nl.ground, n, o.ground);
    Color3.LerpToRef(c.sun, nl.sun, n, o.sun);
    o.sunIntensity = c.sunIntensity + (nl.sunIntensity - c.sunIntensity) * n;
    o.hemiIntensity = c.hemiIntensity + (nl.hemiIntensity - c.hemiIntensity) * n;
    const s = this.scene;
    s.fogColor.copyFrom(o.fog);
    s.clearColor = Color4.FromColor3(o.fog, 1);
    s.fogStart = c.fogStart;
    s.fogEnd = c.fogEnd;
    this.hemi.groundColor.copyFrom(o.ground);
    this.sun.diffuse.copyFrom(o.sun);
    this.sun.intensity = o.sunIntensity;
    this.hemi.intensity = o.hemiIntensity;
  }
}
