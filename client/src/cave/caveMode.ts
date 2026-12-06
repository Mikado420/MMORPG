import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import {
  CAVE_BOSS_EXIT_X,
  CAVE_BOSS_EXIT_Z,
  CAVE_CHEST_X,
  CAVE_CHEST_Z,
  CAVE_EXIT_RANGE,
  CAVE_EXIT_X,
  CAVE_EXIT_Z,
  CAVE_START_X,
  CAVE_START_Z,
  ITEM_NAMES,
  RECIPE_DEFS,
  isCaveWalkable,
  type CaveLeaveFailReason,
} from "@mmorpg/shared";
import { decorQuality } from "../decor/decorConfig";
import type { GameMode } from "../gameMode";
import { GatePrompt } from "../gatePrompt";
import { COMBAT_UI } from "../sceneConfig";
import { moveToRoom } from "../net/roomUrl";
import { CAVE_LOOK } from "./caveConfig";
import { createCaveScene } from "./caveScene";

/** 出られなかった理由の表示 */
const LEAVE_FAIL: Record<CaveLeaveFailReason, string> = {
  dead: "倒れている間は出られません",
  far: "出口から離れています",
};

/** 名前を出す高さ（床から、m）。NameTags は足元の位置に、頭の上の高さを足して出す */
const label = (x: number, z: number, y: number) => new Vector3(x, y - COMBAT_UI.nameTagHeight, z);

/**
 * ゴブリンの洞窟の中（入った人たちだけの部屋）。床は平らで、入れる場所は server と同じ式。
 * 出口（族長を倒したあとは最奥の帰り道の光でも）のそばで外に出られる。
 * 出ると記録は外の部屋に返され、外の大陸の画面（洞窟の入口の前）へ移る
 */
export function createCaveMode(scene: Scene): GameMode {
  const look = createCaveScene(scene, decorQuality());
  const gate = new GatePrompt("洞窟を出る", "外に出る");
  const status = document.createElement("div");
  status.id = "cave-status";
  document.body.appendChild(status);
  let online = false;
  let cleared = false;
  let opened = false;
  const showStatus = () => {
    status.textContent = !cleared
      ? "ゴブリンの洞窟：最奥のゴブリン族長を倒そう"
      : opened
        ? "ゴブリンの洞窟：クリア！ 帰り道の光か出口から外へ"
        : "ゴブリンの洞窟：クリア！ 最奥の宝箱を開けよう";
  };
  showStatus();
  const exitTag = label(CAVE_EXIT_X, CAVE_EXIT_Z, 3);
  const bossExitTag = label(CAVE_BOSS_EXIT_X, CAVE_BOSS_EXIT_Z, 3);
  const chestTag = label(CAVE_CHEST_X, CAVE_CHEST_Z, 1.8);

  return {
    ground: { standHeight: () => 0, walkable: isCaveWalkable },
    start: { x: CAVE_START_X, z: CAVE_START_Z },
    respawnPlace: "洞窟の入口の広間",
    camera: { beta: CAVE_LOOK.cameraBeta, distance: CAVE_LOOK.cameraDistance },
    update(dt, player) {
      look.update(dt);
      const nearExit = Math.hypot(player.x - CAVE_EXIT_X, player.z - CAVE_EXIT_Z) <= CAVE_EXIT_RANGE;
      const nearBossExit = cleared && Math.hypot(player.x - CAVE_BOSS_EXIT_X, player.z - CAVE_BOSS_EXIT_Z) <= CAVE_EXIT_RANGE;
      gate.update(online && (nearExit || nearBossExit));
    },
    showNames(tags, camera) {
      tags.show("place:cave-exit", exitTag, "出口", false, camera, "place");
      if (!cleared) return;
      tags.show("place:cave-boss-exit", bossExitTag, "帰り道の光", false, camera, "place");
      if (!opened) tags.show("place:cave-chest", chestTag, "宝箱", false, camera, "place");
    },
    attach(net, notices) {
      gate.onUse = () => net.leaveCave();
      net.onCaveLeave = (r) => {
        if (r.ok) {
          notices.show("洞窟の外へ出ます…", true);
          moveToRoom(null);
          return;
        }
        gate.setBusy(false);
        notices.show(LEAVE_FAIL[r.reason] ?? "出られませんでした");
      };
      // この洞窟に記録が預けられていない（出たあとに読み込み直したなど）：外の大陸へ戻る
      net.onCaveDenied = () => moveToRoom(null);
      net.onCaveStatus = (s) => {
        if (s.cleared && !cleared) notices.show("ゴブリン族長を倒した！ 最奥に宝箱が現れた", true);
        cleared = s.cleared;
        opened = s.opened;
        look.setCleared(cleared);
        look.setOpened(opened);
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
