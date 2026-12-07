import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import {
  CAVE_EXIT_RANGE,
  DUNGEON_LAYOUTS,
  ITEM_NAMES,
  RECIPE_DEFS,
  closedRuinDoors,
  isRuinWalkable,
  mapWalkable,
  type CaveLeaveFailReason,
  type DungeonId,
} from "@mmorpg/shared";
import { decorQuality } from "../decor/decorConfig";
import type { GameMode } from "../gameMode";
import { GatePrompt } from "../gatePrompt";
import { COMBAT_UI } from "../sceneConfig";
import { moveToRoom } from "../net/roomUrl";
import { RUIN_LOOK } from "../ruin/ruinConfig";
import { createRuinProps } from "../ruin/ruinProps";
import { CAVE_LOOK } from "./caveConfig";
import { createCaveScene } from "./caveScene";

/** 出られなかった理由の表示 */
const LEAVE_FAIL: Record<CaveLeaveFailReason, string> = {
  dead: "倒れている間は出られません",
  far: "出口から離れています",
};

/** ダンジョンごとの表示の言葉 */
const TEXT: Record<DungeonId, {
  todo: string;
  chest: string;
  done: string;
  clearNotice: string;
  respawn: string;
  exit: string;
  gate: [string, string];
  leaving: string;
}> = {
  d1: {
    todo: "ゴブリンの洞窟：最奥のゴブリン族長を倒そう",
    chest: "ゴブリンの洞窟：クリア！ 最奥の宝箱を開けよう",
    done: "ゴブリンの洞窟：クリア！ 帰り道の光か出口から外へ",
    clearNotice: "ゴブリン族長を倒した！ 最奥に宝箱が現れた",
    respawn: "洞窟の入口の広間",
    exit: "出口",
    gate: ["洞窟を出る", "外に出る"],
    leaving: "洞窟の外へ出ます…",
  },
  d2: {
    todo: "湖底の遺跡：床のスイッチで扉を開け、最奥の遺跡の番人を倒そう",
    chest: "湖底の遺跡：クリア！ 最奥の宝箱を開けよう",
    done: "湖底の遺跡：クリア！ 帰り道の光か舟で湖畔の村へ",
    clearNotice: "遺跡の番人を倒した！ 最奥に宝箱が現れた",
    respawn: "小島の舟着き場",
    exit: "舟（湖畔の村へ）",
    gate: ["舟で湖畔の村へ戻る", "村へ戻る"],
    leaving: "舟で湖畔の村へ戻ります…",
  },
};

/** 名前を出す高さ（床から、m）。NameTags は足元の位置に、頭の上の高さを足して出す */
const label = (p: { x: number; z: number }, y: number) => new Vector3(p.x, y - COMBAT_UI.nameTagHeight, p.z);

/**
 * ダンジョン（ゴブリンの洞窟・湖底の遺跡）の中（入った人たちだけの部屋）。床は平らで、入れる場所は server と同じ式。
 * 出口（中ボスを倒したあとは最奥の帰り道の光でも）のそばで外に出られる。
 * 出ると記録は外の部屋に返され、外の大陸の画面（入口の前）へ移る。
 * 遺跡では、仕掛け扉（閉じている扉の中には入れない）と床の仕掛けも、届いた様子に合わせて出す
 */
export function createCaveMode(scene: Scene, dungeon: DungeonId): GameMode {
  const layout = DUNGEON_LAYOUTS[dungeon];
  const text = TEXT[dungeon];
  const look = createCaveScene(scene, decorQuality(), layout, dungeon === "d2" ? RUIN_LOOK : CAVE_LOOK);
  const ruin = dungeon === "d2" ? createRuinProps(scene) : null;
  const doors = closedRuinDoors();
  const gate = new GatePrompt(...text.gate);
  const status = document.createElement("div");
  status.id = "cave-status";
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
  const look3d = dungeon === "d2" ? RUIN_LOOK : CAVE_LOOK;

  return {
    ground: {
      standHeight: () => 0,
      walkable: ruin ? (x, z) => isRuinWalkable(x, z, doors) : (x, z) => mapWalkable(layout.map, x, z),
    },
    start: { x: layout.start.x, z: layout.start.z },
    respawnPlace: text.respawn,
    camera: { beta: look3d.cameraBeta, distance: look3d.cameraDistance },
    update(dt, player) {
      look.update(dt);
      ruin?.update(dt);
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
        if (s.cleared && !cleared) notices.show(text.clearNotice, true);
        cleared = s.cleared;
        opened = s.opened;
        look.setCleared(cleared);
        look.setOpened(opened);
        if (ruin && s.doors) {
          if (s.doors.some((o, i) => o && !doors[i])) notices.show("ゴゴゴ…… どこかで石の扉が開いた", true);
          s.doors.forEach((o, i) => (doors[i] = o));
          ruin.setDoors(doors);
        }
        if (ruin && s.traps) ruin.setTraps(s.traps);
        showStatus();
      };
      net.onChest = (c) => {
        notices.show("宝箱を開けた！", true);
        for (const e of c.items) notices.show(`${ITEM_NAMES[e.item]} ×${e.count}`);
        if (c.recipe) notices.show(`レシピ書：「${RECIPE_DEFS[c.recipe].name}」を覚えた（鍛冶屋で作れる）`, true);
      };
    },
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
