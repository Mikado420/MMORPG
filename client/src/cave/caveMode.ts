import { audio } from "../audio/audio";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import {
  CAVE_EXIT_RANGE,
  DUNGEON_LAYOUTS,
  ITEM_NAMES,
  RECIPE_DEFS,
  closedRuinDoors,
  isGuardianWalkable,
  isRuinWalkable,
  mapWalkable,
  type DungeonId,
} from "@mmorpg/shared";
import { decorQuality } from "../decor/decorConfig";
import type { GameMode } from "../gameMode";
import { GatePrompt } from "../gatePrompt";
import { CAMERA, COMBAT_UI } from "../sceneConfig";
import { moveToRoom } from "../net/roomUrl";
import { ROOT_LOOK } from "../root/rootConfig";
import { createRootProps } from "../root/rootProps";
import { RUIN_LOOK } from "../ruin/ruinConfig";
import { createRuinProps } from "../ruin/ruinProps";
import { GUARDIAN_LOOK } from "../guardian/guardianConfig";
import { GuardianFight } from "../guardian/guardianFight";
import { CAVE_LOOK } from "./caveConfig";
import { DUNGEON_TEXT, LEAVE_FAIL, bossRecordText } from "./dungeonText";
import { createCaveScene } from "./caveScene";

/** 名前を出す高さ（床から、m）。NameTags は足元の位置に、頭の上の高さを足して出す */
const label = (p: { x: number; z: number }, y: number) => new Vector3(p.x, y - COMBAT_UI.nameTagHeight, p.z);

/** ダンジョンごとの景色の色とカメラ */
const LOOKS = { d1: CAVE_LOOK, d2: RUIN_LOOK, d3: ROOT_LOOK, d4: GUARDIAN_LOOK, d5: CAVE_LOOK } as const;

/**
 * ダンジョン（ゴブリンの洞窟・湖底の遺跡・古樹の根の迷宮）の中（入った人たちだけの部屋）。床は平らで、入れる場所は server と同じ式。
 * 出口（中ボスを倒したあとは最奥の帰り道の光でも）のそばで外に出られる。
 * 出ると記録は外の部屋に返され、外の大陸の画面（入口の前）へ移る。
 * 遺跡では、仕掛け扉（閉じている扉の中には入れない）と床の仕掛けも、根の迷宮ではマッシドキングの胞子撒きの印も、
 * 届いた様子に合わせて出す
 */
export function createCaveMode(scene: Scene, dungeon: DungeonId): GameMode {
  const layout = DUNGEON_LAYOUTS[dungeon];
  const text = DUNGEON_TEXT[dungeon];
  const look3d = LOOKS[dungeon];
  const look = createCaveScene(scene, decorQuality(), layout, look3d);
  const ruin = dungeon === "d2" ? createRuinProps(scene) : null;
  const root = dungeon === "d3" ? createRootProps(scene, decorQuality()) : null;
  const fight = dungeon === "d4" ? new GuardianFight(scene, decorQuality()) : null;
  const doors = closedRuinDoors();
  const gate = new GatePrompt(...text.gate);
  const status = document.createElement("div");
  status.id = "cave-status";
  status.className = "ui-chip";
  document.body.appendChild(status);
  let online = false;
  let cleared = false;
  let opened = false;
  const showStatus = () => {
    status.textContent = !cleared ? text.todo : opened ? text.done : text.chest;
  };
  showStatus();
  const exitTag = label(layout.exit, 3);
  const bossExitTag = label(layout.bossExit, 3);
  const chestTag = label(layout.chest, 1.8);

  return {
    ground: {
      standHeight: () => 0,
      walkable: ruin ? (x, z) => isRuinWalkable(x, z, doors) : fight ? isGuardianWalkable : (x, z) => mapWalkable(layout.map, x, z),
    },
    start: { x: layout.start.x, z: layout.start.z },
    respawnPlace: text.respawn,
    camera: { beta: look3d.cameraBeta, distance: look3d.cameraDistance, targetHeight: CAMERA.indoorTargetHeight },
    update(dt, player) {
      look.update(dt);
      ruin?.update(dt);
      root?.update(dt);
      fight?.update(dt, player);
      const nearExit = Math.hypot(player.x - layout.exit.x, player.z - layout.exit.z) <= CAVE_EXIT_RANGE;
      const nearBossExit = cleared && Math.hypot(player.x - layout.bossExit.x, player.z - layout.bossExit.z) <= CAVE_EXIT_RANGE;
      gate.update(online && (nearExit || nearBossExit));
    },
    showNames(tags, camera) {
      tags.show("place:cave-exit", exitTag, text.exit, false, camera, "place");
      if (!cleared) return;
      tags.show("place:cave-boss-exit", bossExitTag, "帰り道の光", false, camera, "place");
      if (!opened) tags.show("place:cave-chest", chestTag, "宝箱", false, camera, "place");
    },
    attach(net, notices) {
      gate.onUse = () => net.leaveCave();
      fight?.attach(net, notices);
      net.onCaveLeave = (r) => {
        if (r.ok) {
          notices.show(text.leaving, true);
          moveToRoom(null);
          return;
        }
        gate.setBusy(false);
        notices.show(LEAVE_FAIL[r.reason] ?? "出られませんでした");
      };
      // この洞窟に記録が預けられていない（出たあとに読み込み直したなど）：外の大陸へ戻る
      net.onCaveDenied = () => moveToRoom(null);
      net.onCaveStatus = (s) => {
        if (s.cleared && !cleared && text.clearNotice) {
          notices.show(text.clearNotice, true);
          if (s.bosses) notices.show(bossRecordText(s.bosses));
        }
        cleared = s.cleared;
        opened = s.opened;
        look.setCleared(cleared);
        look.setOpened(opened);
        if (ruin && s.doors) {
          if (s.doors.some((o, i) => o && !doors[i])) {
            notices.show("ゴゴゴ…… どこかで石の扉が開いた", true);
            audio.play("doorOpen");
          }
          s.doors.forEach((o, i) => (doors[i] = o));
          ruin.setDoors(doors);
        }
        if (s.traps) (ruin ?? root ?? fight)?.setTraps(s.traps);
        fight?.setStatus(s.guardian);
        showStatus();
      };
      net.onChest = (c) => {
        notices.show("宝箱を開けた！", true);
        audio.play("chest");
        for (const e of c.items) notices.show(`${ITEM_NAMES[e.item]} ×${e.count}`);
        if (c.recipe) notices.show(`レシピ書：「${RECIPE_DEFS[c.recipe].name}」を覚えた（鍛冶屋で作れる）`, true);
      };
    },
    onWorld: (state, selfId) => fight?.onWorld(state, selfId),
    onInventory() {},
    onEquipment() {},
    onStatus(s) {
      online = s === "online";
      if (s === "moving") return;
      gate.setBusy(false);
      if (s === "failed" || s === "replaced") status.textContent = "接続が切れました。読み込み直すと外に戻ります";
    },
  };
}
