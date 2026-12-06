import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { Scene } from "@babylonjs/core/scene";
import { SCENE } from "./sceneConfig";

/** 空と地面だけの空のシーンを作る */
export function createEmptyScene(engine: Engine, canvas: HTMLCanvasElement): Scene {
  const scene = new Scene(engine);

  // 空：背景色と、遠くを空の色に溶かす霧
  const sky = Color3.FromHexString(SCENE.skyColor);
  scene.clearColor = Color4.FromColor3(sky, 1);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = sky;
  scene.fogStart = SCENE.fogStart;
  scene.fogEnd = SCENE.fogEnd;

  // 仮のカメラ（M1 で三人称カメラに置き換える）
  const camera = new ArcRotateCamera(
    "camera",
    -Math.PI / 2,
    SCENE.cameraBeta,
    SCENE.cameraDistance,
    Vector3.Zero(),
    scene,
  );
  camera.lowerRadiusLimit = 5;
  camera.upperRadiusLimit = 150;
  camera.upperBetaLimit = Math.PI / 2 - 0.05;
  camera.attachControl(canvas, true);

  // 光：空からの柔らかい光＋太陽
  const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.7;
  hemi.groundColor = new Color3(0.35, 0.35, 0.4);
  const sun = new DirectionalLight("sun", new Vector3(-0.5, -1, -0.3), scene);
  sun.intensity = 0.6;

  // 地面
  const ground = CreateGround(
    "ground",
    { width: SCENE.groundSize, height: SCENE.groundSize },
    scene,
  );
  const groundMat = new StandardMaterial("groundMat", scene);
  groundMat.diffuseColor = Color3.FromHexString(SCENE.groundColor);
  groundMat.specularColor = Color3.Black();
  ground.material = groundMat;

  return scene;
}
