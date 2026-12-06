import { Engine } from "@babylonjs/core/Engines/engine";
import { CombatOverlay } from "./combatOverlay";
import { EnemyView } from "./enemyView";
import { FollowCamera } from "./followCamera";
import { Hud } from "./hud";
import { InputState } from "./input";
import { LocalPlayer } from "./localPlayer";
import { Network } from "./net/network";
import { resolveServerUrl } from "./net/serverUrl";
import { RemotePlayers } from "./remotePlayers";
import { createEmptyScene } from "./scene";
import { Terrain } from "./terrain/terrain";
import { loadHeightmap } from "./terrain/heightmap";
import { SkillButtons } from "./skillButtons";
import { setupTouchControls } from "./touchControls";

// 読み込み中の表示（index.html にある）。最初の1フレームを描いたら消す
let loading: HTMLElement | null = document.getElementById("loading");

const canvas = document.getElementById("game-canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("canvas が見つかりません");
}

// スマホの軽さを優先し、高解像度（devicePixelRatio）には合わせない
const engine = new Engine(canvas, true, { adaptToDeviceRatio: false });
const scene = createEmptyScene(engine);

const input = new InputState(canvas);
setupTouchControls(input);

// 第1大陸の地形（?lod=0.6 のように付けると、細かく描く範囲を狭くして軽くできる）
const lodParam = Number(new URLSearchParams(window.location.search).get("lod"));
const heights = await loadHeightmap();
const terrain = new Terrain(scene, heights, lodParam > 0 ? lodParam : 1);

const overlay = new CombatOverlay(scene);
const enemies = new EnemyView(scene, terrain, overlay);
const player = new LocalPlayer(scene, terrain, () => enemies.targets());
const remotes = new RemotePlayers(scene, terrain);
// 先にキャラを地面の高さに置いてからカメラを作る（カメラが地面の下から始まらないように）
player.update(0, input, -Math.PI / 2, null);
const followCamera = new FollowCamera(scene, player.position);
const hud = new Hud();
const skillButtons = new SkillButtons(input);
terrain.prepare(player.position.x, player.position.z);

// サーバーとの接続（接続先がなければ1人で動かす）
const net = new Network();
net.onState = (state, selfId) => {
  const self = state.players.get(selfId);
  if (self) player.reconcile(self);
  remotes.onState(state, selfId, performance.now());
  enemies.onState(state.enemies, state.hits, selfId, performance.now());
};
net.onStatusChange = (status) => {
  if (status !== "online") {
    remotes.clear();
    enemies.clear();
  }
};
const serverUrl = resolveServerUrl();
if (serverUrl) net.connect(serverUrl);

const sendInput = net.sendInput.bind(net);

engine.runRenderLoop(() => {
  // 一時停止などで大きく飛ばないよう、1フレームの経過時間に上限をつける
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
  player.update(dt, input, followCamera.alpha, net.online ? sendInput : null);
  remotes.update(performance.now(), dt);
  followCamera.update(dt, input, player.position);
  terrain.update(followCamera.camera.position.x, followCamera.camera.position.z);
  hud.show(net.status, remotes.count + 1);
  hud.showHp(player.hp, player.maxHp);
  hud.showMp(player.mp, player.maxMp);
  skillButtons.update(player.slashCooldownLeft, player.thrustCooldownLeft, player.mp);
  scene.render();
  // 描いたあとのカメラで、HP のバーとダメージの数字の位置を合わせる
  overlay.begin();
  enemies.update(performance.now(), dt, followCamera.camera.position);
  overlay.end(dt);
  loading?.remove();
  loading = null;
});

window.addEventListener("resize", () => {
  engine.resize();
});
