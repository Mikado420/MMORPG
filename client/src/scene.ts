import type { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Materials/colorCurves";
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { GRADE } from "./lighting/lightConfig";
import { SCENE } from "./sceneConfig";

/** 空と光だけのシーン（地形は Terrain が作る）を作る */
export function createEmptyScene(engine: Engine): Scene {
  const scene = new Scene(engine);

  // 空：背景色と、遠くを空の色に溶かす霧
  const fog = Color3.FromHexString(SCENE.fogColor);
  scene.clearColor = Color4.FromColor3(fog, 1);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = fog;
  scene.fogStart = SCENE.fogStart;
  scene.fogEnd = SCENE.fogEnd;

  // 光：空からの柔らかい光＋太陽
  const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
  hemi.intensity = SCENE.skyLightIntensity;
  hemi.diffuse = Color3.FromHexString(SCENE.skyLight);
  hemi.groundColor = Color3.FromHexString(SCENE.skyLightGround);
  const [dx, dy, dz] = SCENE.sunDirection;
  const sun = new DirectionalLight("sun", new Vector3(dx, dy, dz), scene);
  sun.diffuse = Color3.FromHexString(SCENE.sunColor);
  sun.intensity = SCENE.sunIntensity;

  // 色の仕上げ：コントラストと彩度を少し上げて、明るいアニメ調の色合いにする
  const ip = scene.imageProcessingConfiguration;
  ip.isEnabled = true;
  ip.contrast = GRADE.contrast;
  ip.exposure = GRADE.exposure;
  ip.colorCurvesEnabled = true;
  const curves = new ColorCurves();
  curves.globalSaturation = GRADE.saturation;
  ip.colorCurves = curves;

  return scene;
}
