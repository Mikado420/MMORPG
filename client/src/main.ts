import { Engine } from "@babylonjs/core/Engines/engine";
import { createEmptyScene } from "./scene";

const canvas = document.getElementById("game-canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("canvas が見つかりません");
}

// スマホの軽さを優先し、高解像度（devicePixelRatio）には合わせない
const engine = new Engine(canvas, true, { adaptToDeviceRatio: false });
const scene = createEmptyScene(engine, canvas);

engine.runRenderLoop(() => {
  scene.render();
});

window.addEventListener("resize", () => {
  engine.resize();
});
