import { Engine } from "@babylonjs/core/Engines/engine";
import { FollowCamera } from "./followCamera";
import { Hud } from "./hud";
import { InputState } from "./input";
import { LocalPlayer } from "./localPlayer";
import { Network } from "./net/network";
import { resolveServerUrl } from "./net/serverUrl";
import { RemotePlayers } from "./remotePlayers";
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
const player = new LocalPlayer(scene);
const remotes = new RemotePlayers(scene);
const followCamera = new FollowCamera(scene, player.position);
const hud = new Hud();

// サーバーとの接続（接続先がなければ1人で動かす）
const net = new Network();
net.onState = (state, selfId) => {
  const self = state.players.get(selfId);
  if (self) player.reconcile(self);
  remotes.onState(state, selfId, performance.now());
};
net.onStatusChange = (status) => {
  if (status !== "online") remotes.clear();
};
const serverUrl = resolveServerUrl();
if (serverUrl) void net.connect(serverUrl);

const sendInput = net.sendInput.bind(net);

engine.runRenderLoop(() => {
  // 一時停止などで大きく飛ばないよう、1フレームの経過時間に上限をつける
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
  player.update(dt, input, followCamera.alpha, net.online ? sendInput : null);
  remotes.update(performance.now());
  followCamera.update(dt, input, player.position);
  hud.show(net.status, remotes.count + 1);
  scene.render();
});

window.addEventListener("resize", () => {
  engine.resize();
});
