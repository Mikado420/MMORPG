import { Engine } from "@babylonjs/core/Engines/engine";
import { FollowCamera } from "./followCamera";
import { InputState } from "./input";
import { Player } from "./player";
import { createEmptyScene } from "./scene";
import { setupTouchControls } from "./touchControls";

const canvas = document.getElementById("game-canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("canvas が見つかりません");
}

// スマホの軽さを優先し、高解像度（devicePixelRatio）には合わせない
const engine = new Engine(canvas, true, { adaptToDeviceRatio: false });
const scene = createEmptyScene(engine);

const input = new InputState(canvas);
setupTouchControls(input);
const player = new Player(scene);
const followCamera = new FollowCamera(scene, player.position);

engine.runRenderLoop(() => {
  // 一時停止などで大きく飛ばないよう、1フレームの経過時間に上限をつける
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
  player.update(dt, input, followCamera.alpha);
  followCamera.update(dt, input, player.position);
  scene.render();
});

window.addEventListener("resize", () => {
  engine.resize();
});
