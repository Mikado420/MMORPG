import { audio } from "./audio/audio";
import { setupUiClick } from "./audio/uiClick";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { JOB_DEFS, PLAYER_HEIGHT, dungeonOfCaveId, parsePotionItem, type EquipmentView } from "@mmorpg/shared";
import { createCaveMode } from "./cave/caveMode";
import { CombatOverlay } from "./combatOverlay";
import { DropView } from "./dropView";
import { EnemyView } from "./enemyView";
import { Feedback } from "./feedback";
import { FollowCamera } from "./followCamera";
import { HIT_FX } from "./fx/fxConfig";
import { CameraShake, HitStop } from "./fx/hitStop";
import { RunFx } from "./fx/runFx";
import { graphicsLevel } from "./graphics";
import { Hud } from "./hud";
import { InputState } from "./input";
import { EquipmentList } from "./equipmentList";
import { InventoryPanel } from "./inventoryPanel";
import { MapData } from "./map/mapData";
import { Minimap } from "./map/minimap";
import { WorldMapPage } from "./map/worldMapPage";
import { MenuPanel } from "./menu/menuPanel";
import { RecordPage } from "./menu/recordPage";
import { SettingsPage } from "./menu/settingsPage";
import { LocalPlayer } from "./localPlayer";
import { MagicFx } from "./magicFx";
import { Network } from "./net/network";
import { caveIdFromUrl, cavePath, moveToRoom, takeRoomMoved } from "./net/roomUrl";
import { resolveServerUrl } from "./net/serverUrl";
import { RemotePlayers } from "./remotePlayers";
import { NameTags } from "./nameTags";
import { Notices } from "./notices";
import { createEmptyScene } from "./scene";
import { SkillButtons } from "./skillButtons";
import { SkillTreePanel } from "./skillTreePanel";
import { StatPanel } from "./statPanel";
import { setupTouchControls } from "./touchControls";
import { setupDebugTouch } from "./debugTouch";
import { showTitleScreen } from "./titleScreen";
import { createWorldMode } from "./worldMode";
import { BuffBadge } from "./buffBadge";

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
setupDebugTouch();
setupUiClick();

// ダンジョンの中（?cave=…。番号でゴブリンの洞窟か湖底の遺跡かが決まる）か、外の大陸か。場所ごとの景色・画面は mode が受け持つ
const serverUrl = resolveServerUrl();
const caveId = caveIdFromUrl();
// 洞窟は server の部屋なので、1人で動かすときは外の大陸に戻す
if (caveId && !serverUrl) moveToRoom(null);
const mode = caveId ? createCaveMode(scene, dungeonOfCaveId(caveId)) : await createWorldMode(scene);
const ground = mode.ground;

const overlay = new CombatOverlay(scene);
const enemies = new EnemyView(scene, ground, overlay);
const drops = new DropView(scene, ground);
// 魔法の見た目（自分とほかの人の魔力弾・火球・瞬間移動）。弾は見えている敵に当たるところまで飛ばす
const magic = new MagicFx(scene, ground, () => enemies.targets());
const player = new LocalPlayer(scene, ground, () => enemies.targets(), magic, mode.start);
const remotes = new RemotePlayers(scene, ground, magic);
// 先にキャラを地面の高さに置いてからカメラを作る（カメラが地面の下から始まらないように）
player.update(0, input, -Math.PI / 2, null);
const followCamera = new FollowCamera(scene, player.position, mode.camera, mode.ground);
const hud = new Hud();
hud.respawnPlace = mode.respawnPlace;
const skillButtons = new SkillButtons(input);
const menu = new MenuPanel();
const skillTree = new SkillTreePanel(menu.page("skill"));
const statPanel = new StatPanel(menu.page("stat"));
const inventory = new InventoryPanel(menu.page("bag"));
const equipment = new EquipmentList();
const settings = new SettingsPage(menu.page("settings"));
menu.page("equip").classList.add("equip-page");
menu.page("equip").appendChild(equipment.el);
const record = new RecordPage(menu.page("log"));
// ミニマップと大きな地図（外の大陸だけ。洞窟の中では出さない）
const mapData = mode.heights ? new MapData(mode.heights) : null;
const worldMap = new WorldMapPage(menu.page("map"), mapData);
const minimap = mapData ? new Minimap(mapData, { enemies: () => enemies.targets(), players: () => remotes.positions() }) : null;
if (minimap) minimap.onTap = () => menu.show("map");
skillButtons.onEmptyTap = () => menu.show("skill");
let skillLeft = 0;
let statLeft = 0;
skillTree.onPoints = (left) => menu.setBadge((skillLeft = left) > 0 || statLeft > 0);
statPanel.onPoints = (left) => menu.setBadge(skillLeft > 0 || (statLeft = left) > 0);
menu.onTab = (id) => {
  if (id === "map") worldMap.refresh();
  if (id === "skill") skillTree.reset();
  if (id === "stat") statPanel.reset();
};
const nameTags = new NameTags(overlay);
const notices = new Notices();
// プレイヤーの足元の位置（受けたダメージや、レベルアップの表示に使う）
const footOf = (id: string): Vector3 | null => {
  if (id !== net.selfId) return remotes.footOf(id);
  const p = player.position;
  return new Vector3(p.x, p.y - PLAYER_HEIGHT / 2, p.z);
};
enemies.attackerFoot = footOf;
// 動きの手応え：ヒットストップ、カメラの揺れ、走る飾り（土ぼこり・風の線・回避の残像）
const hitStop = new HitStop();
const shake = new CameraShake();
const shakeOffset = { x: 0, y: 0 };
const runFx = new RunFx(scene, graphicsLevel());
enemies.onMyHit = (heavy) => {
  hitStop.trigger(heavy ? HIT_FX.stopHeavySec : HIT_FX.stopSec);
  shake.add(heavy ? HIT_FX.shakeHeavyAmp : HIT_FX.shakeAmp, heavy ? HIT_FX.shakeHeavySec : HIT_FX.shakeSec);
};
const feedback = new Feedback(overlay, notices, footOf);
mode.prepare?.(player.position.x, player.position.z);

// 戦いの行進曲で強化されている人の id
const marching = new Set<string>();
// 自分の毒の残り時間（秒）
let selfPoison = 0;
// 自分の、動きが遅くなっている残り時間（秒）
let selfSlow = 0;
// サーバーとの接続（接続先がなければ1人で動かす）
const net = new Network();
net.onState = (state, selfId) => {
  const now = performance.now();
  const self = state.players.get(selfId);
  if (self) {
    player.reconcile(self);
    mode.onSelf?.({ job: self.job, level: self.level });
  }
  selfPoison = self?.poison ?? 0;
  // ミストフェアリーの冷たい霧で動きが遅くなったら知らせる（遅くなっていなかったところから遅くなったとき）
  const slow = self?.slowLeft ?? 0;
  if (slow > 0 && selfSlow <= 0) notices.show("冷たい霧で動きが遅くなった！");
  selfSlow = slow;
  hud.showPoison(selfPoison);
  hud.showMarch(self?.march ?? 0);
  // 戦いの行進曲で強化されている人（頭の上の名前に印を付ける）
  marching.clear();
  state.players.forEach((p, id) => {
    if ((p.march ?? 0) > 0) marching.add(id);
  });
  remotes.onState(state, selfId, now);
  enemies.onState(state.enemies, state.hits, selfId, now);
  drops.onState(state.drops);
  feedback.onState(state, selfId);
  mode.onWorld?.(state, selfId);
};
// ゴールドが増えたら、増えたぶんを知らせる（入室したときの最初の届きは知らせない）
let lastGold: number | null = null;
net.onInventory = (items, gold) => {
  inventory.set(items, gold);
  mode.onInventory(items, gold);
  if (lastGold !== null && gold > lastGold) {
    notices.show(`+${gold - lastGold} G`, false, true);
    audio.play("coin");
  }
  lastGold = gold;
};
const buffBadge = new BuffBadge();
// アンチドートは毒のときだけ使う
inventory.onUse = (item) => {
  if (parsePotionItem(item)?.potion === "antidote" && selfPoison <= 0) {
    audio.play("deny");
    notices.show("毒にはかかっていません", false, true);
    return;
  }
  net.useItem(item);
};
let lastView: EquipmentView | null = null;
net.onEquipment = (view) => {
  buffBadge.set(view.buff);
  player.skills = view.skills;
  equipment.set(view);
  lastView = view;
  mode.onEquipment(view);
};
equipment.onEquip = (i) => {
  audio.play("equip");
  net.equip(i);
};
skillTree.onUp = (id) => net.skillUp(id);
skillTree.onSlot = (slot, id) => net.skillSlot(slot, id);
net.onSkillResult = (r) => {
  skillTree.showResult(r);
  if (r.action !== "reset") audio.play(r.ok ? "allocate" : "deny");
};
statPanel.onAlloc = (add) => net.statAlloc(add);
net.onStatResult = (r) => {
  statPanel.showResult(r);
  if (r.action !== "reset") audio.play(r.ok ? "allocate" : "deny");
};
equipment.onUnequip = (slot) => {
  audio.play("equip", { pitch: 0.85 });
  net.unequip(slot);
};
net.onNames = () => {
  settings.setName(net.selfName, net.online);
  hud.setName(net.selfName);
};
settings.onRename = (name) => net.rename(name);
settings.transfer.onIssue = () => net.issueTransfer();
net.onTransferCode = (msg) => settings.transfer.set(msg);
mode.attach(net, notices);
// 記録のタブ：倒したボスと見つけた場所は石碑の知らせ、風の欠片は場所の記録の知らせで届く
{
  const onSteles = net.onSteles;
  net.onSteles = (m) => {
    onSteles(m);
    record.set({ bosses: m.bosses ?? [], found: m.found ? m.found.length : null });
  };
  const onPoiState = net.onPoiState;
  net.onPoiState = (m) => {
    onPoiState(m);
    record.set({ shards: m.shards.length, rewards: m.shardRewards });
  };
}
if (mapData) {
  // 見つけた場所の記録（石碑の知らせと同じ message で届く）。新しく見つけたら知らせる
  const onSteles = net.onSteles;
  let firstFound = true;
  net.onSteles = (m) => {
    onSteles(m);
    if (m.found) mapData.setFound(m.found, firstFound);
    firstFound = false;
    if (menu.open && menu.tab === "map") worldMap.refresh();
  };
  mapData.onFound = (fresh) => notices.show(`見つけた：${fresh.map((p) => p.name).join("、")}`, true);
}
net.onStatusChange = (status) => {
  settings.setName(net.selfName, status === "online");
  hud.setName(net.selfName);
  mode.onStatus(status);
  if (status !== "online") {
    lastGold = null;
    player.skills = null;
    equipment.set(null);
    lastView = null;
    remotes.clear();
    magic.clear();
    enemies.clear();
    drops.clear();
    feedback.clear();
    selfPoison = 0;
    hud.showPoison(0);
  }
};
// 外の大陸に来たときは、最初の画面（はじめから・引き継ぐ）を出してからつなぐ。
// 洞窟に入る・出るために読み込み直したときは出さない
const roomMoved = takeRoomMoved();
if (serverUrl) {
  const url = serverUrl;
  void (async () => {
    if (!caveId && !roomMoved) await showTitleScreen(url);
    net.connect(url, caveId ? cavePath(caveId) : undefined);
  })();
}

const sendInput = net.sendInput.bind(net);
let wasDown = false;

engine.runRenderLoop(() => {
  // 一時停止などで大きく飛ばないよう、1フレームの経過時間に上限をつける
  const realDt = Math.min(engine.getDeltaTime() / 1000, 0.1);
  // ヒットストップ中は、自分の動きと敵の動きだけ止める
  const dt = hitStop.scale(realDt);
  player.update(dt, input, followCamera.alpha, net.online ? sendInput : null);
  const now = performance.now();
  remotes.update(now, realDt);
  drops.update(realDt);
  magic.update(dt);
  followCamera.update(dt, input, player.position, player.dashing);
  shake.update(realDt, shakeOffset);
  followCamera.setShake(shakeOffset.x, shakeOffset.y);
  runFx.update(dt, footOf(net.selfId) ?? player.position, player.mesh.rotation.y, player.speed, player.dashing, player.dodging);
  mode.setMist?.(enemies.mistLevel(player.position.x, player.position.z));
  mode.update(dt, player.position, followCamera.camera.position);
  minimap?.update(realDt, player.position.x, player.position.z, player.mesh.rotation.y);
  worldMap.setSelf(player.position.x, player.position.z, player.mesh.rotation.y);
  // 部屋にいる人数（近くにいない人も含む。名前の一覧は全員ぶん届く）
  hud.show(net.status, Math.max(1, net.names.size));
  hud.showHp(player.hp, player.maxHp);
  hud.showDeath(player.respawnLeft);
  audio.setListener(player.position.x, player.position.z);
  const down = player.hp <= 0;
  if (down !== wasDown) audio.play(down ? "down" : "revive");
  wasDown = down;
  hud.showMp(player.mp, player.maxMp);
  hud.showLevel(JOB_DEFS[player.job].name, player.level, player.exp);
  equipment.setLevel(player.level);
  skillButtons.update(player.job, player.activeSkills(), player.slashCooldownLeft, player.thrustCooldownLeft, player.mp, (id) => player.treeCooldownLeft(id));
  skillTree.set(player.job, player.level, player.skills);
  statPanel.set(player.job, player.level, lastView?.job === player.job ? lastView : null);
  scene.render();
  // 描いたあとのカメラで、HP のバーとダメージの数字の位置を合わせる
  overlay.begin();
  enemies.update(now, dt, followCamera.camera.position);
  overlay.end(realDt);
  // 頭の上の名前（自分とほかの人）
  nameTags.begin();
  for (const [id, name] of net.names) {
    const foot = footOf(id);
    if (foot) nameTags.show(id, foot, marching.has(id) ? `♪${name}` : name, id === net.selfId, followCamera.camera.position);
  }
  mode.showNames(nameTags, followCamera.camera.position);
  nameTags.end();
  loading?.remove();
  loading = null;
});

window.addEventListener("resize", () => {
  engine.resize();
});
