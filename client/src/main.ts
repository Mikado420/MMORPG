import { Engine } from "@babylonjs/core/Engines/engine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PLAYER_HEIGHT, STELES } from "@mmorpg/shared";
import { CombatOverlay } from "./combatOverlay";
import { DropView } from "./dropView";
import { EnemyView } from "./enemyView";
import { Feedback } from "./feedback";
import { FollowCamera } from "./followCamera";
import { Hud } from "./hud";
import { InputState } from "./input";
import { InventoryPanel } from "./inventoryPanel";
import { LocalPlayer } from "./localPlayer";
import { Network } from "./net/network";
import { resolveServerUrl } from "./net/serverUrl";
import { RemotePlayers } from "./remotePlayers";
import { NameTags } from "./nameTags";
import { Notices } from "./notices";
import { createEmptyScene } from "./scene";
import { Terrain } from "./terrain/terrain";
import { loadHeightmap } from "./terrain/heightmap";
import { createDecor } from "./decor";
import { decorQuality } from "./decor/decorConfig";
import { createTown } from "./town/buildingMesh";
import { NpcView } from "./town/npcView";
import { createSteleMeshes } from "./steleMesh";
import { Ambience } from "./hills/ambience";
import { createHills } from "./hills";
import { SkillButtons } from "./skillButtons";
import { SteleUi } from "./steleUi";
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

createDecor(scene, terrain);
createSteleMeshes(scene, terrain);
const hills = createHills(scene, terrain, decorQuality());
const ambience = new Ambience(scene);
const townLabels = [...createTown(scene, terrain, decorQuality()), ...hills.labels];
const overlay = new CombatOverlay(scene);
const enemies = new EnemyView(scene, terrain, overlay);
const drops = new DropView(scene, terrain);
const player = new LocalPlayer(scene, terrain, () => enemies.targets());
const remotes = new RemotePlayers(scene, terrain);
// 先にキャラを地面の高さに置いてからカメラを作る（カメラが地面の下から始まらないように）
player.update(0, input, -Math.PI / 2, null);
const followCamera = new FollowCamera(scene, player.position);
const hud = new Hud();
const skillButtons = new SkillButtons(input);
const inventory = new InventoryPanel();
const nameTags = new NameTags(overlay);
const npcs = new NpcView(scene, terrain, townLabels, decorQuality());
const notices = new Notices();
const steles = new SteleUi();
// プレイヤーの足元の位置（受けたダメージや、レベルアップの表示に使う）
const footOf = (id: string): Vector3 | null => {
  if (id !== net.selfId) return remotes.footOf(id);
  const p = player.position;
  return new Vector3(p.x, p.y - PLAYER_HEIGHT / 2, p.z);
};
const feedback = new Feedback(overlay, notices, footOf);
terrain.prepare(player.position.x, player.position.z);

// サーバーとの接続（接続先がなければ1人で動かす）
const net = new Network();
net.onState = (state, selfId) => {
  const now = performance.now();
  const self = state.players.get(selfId);
  if (self) player.reconcile(self);
  remotes.onState(state, selfId, now);
  enemies.onState(state.enemies, state.hits, selfId, now);
  drops.onState(state.drops);
  feedback.onState(state, selfId);
};
net.onInventory = (items) => {
  inventory.set(items);
  npcs.enhance.setItems(items);
  npcs.craft.setItems(items);
};
net.onEquipment = (view) => {
  inventory.equipment.set(view);
  npcs.enhance.setEquipment(view);
  npcs.craft.setEquipment(view);
};
net.onCraftStarted = (r) => npcs.craft.showStarted(r);
net.onCraftResult = (r) => npcs.craft.showResult(r);
npcs.craft.onStart = (recipe, count) => net.craftStart(recipe, count);
npcs.craft.onFinish = (scores) => net.craftFinish(scores);
net.onEnhanceResult = (r) => npcs.enhance.showResult(r);
net.onSteles = (m) => {
  steles.setKnown(m.known);
  if (m.learned) notices.show(`転移の石碑に触れた：${STELES[m.learned].name}`, true);
};
net.onWarpResult = (r) => steles.showResult(r);
steles.onWarp = (to) => net.warp(to);
inventory.equipment.onEquip = (i) => net.equip(i);
inventory.equipment.onUnequip = (slot) => net.unequip(slot);
npcs.enhance.onEnhance = (slot) => net.enhance(slot);
net.onNames = () => inventory.setName(net.selfName, net.online);
inventory.onRename = (name) => net.rename(name);
net.onStatusChange = (status) => {
  inventory.setName(net.selfName, status === "online");
  if (status !== "online") {
    inventory.equipment.set(null);
    npcs.enhance.hide();
    npcs.craft.hide();
    steles.setKnown(null);
    remotes.clear();
    enemies.clear();
    drops.clear();
    feedback.clear();
  }
};
const serverUrl = resolveServerUrl();
if (serverUrl) net.connect(serverUrl);

const sendInput = net.sendInput.bind(net);

engine.runRenderLoop(() => {
  // 一時停止などで大きく飛ばないよう、1フレームの経過時間に上限をつける
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
  player.update(dt, input, followCamera.alpha, net.online ? sendInput : null);
  const now = performance.now();
  remotes.update(now, dt);
  npcs.update(dt, player.position);
  steles.update(player.position.x, player.position.z);
  hills.windmills.update(dt);
  ambience.update(dt, player.position.x, player.position.z);
  drops.update(dt);
  followCamera.update(dt, input, player.position);
  terrain.update(followCamera.camera.position.x, followCamera.camera.position.z);
  // 部屋にいる人数（近くにいない人も含む。名前の一覧は全員ぶん届く）
  hud.show(net.status, Math.max(1, net.names.size));
  hud.showHp(player.hp, player.maxHp);
  hud.showDeath(player.respawnLeft);
  hud.showMp(player.mp, player.maxMp);
  hud.showLevel(player.level, player.exp);
  skillButtons.update(player.slashCooldownLeft, player.thrustCooldownLeft, player.mp);
  scene.render();
  // 描いたあとのカメラで、HP のバーとダメージの数字の位置を合わせる
  overlay.begin();
  enemies.update(now, dt, followCamera.camera.position);
  overlay.end(dt);
  // 頭の上の名前（自分とほかの人）
  nameTags.begin();
  for (const [id, name] of net.names) {
    const foot = footOf(id);
    if (foot) nameTags.show(id, foot, name, id === net.selfId, followCamera.camera.position);
  }
  npcs.showNames(nameTags, followCamera.camera.position);
  nameTags.end();
  loading?.remove();
  loading = null;
});

window.addEventListener("resize", () => {
  engine.resize();
});
